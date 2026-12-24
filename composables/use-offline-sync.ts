import type { SyncChange, SyncOpResult, SyncPullResponse, SyncSnapshot, SyncOp, SyncRejectionCode } from '~~/shared/types/sync'
import type { TodoListSummary } from '~~/shared/types/lists'
import type { TaskDto } from '~~/shared/types/tasks'
import type { CreateTaskInput, UpdateTaskInput } from '~~/shared/validation/tasks'
import { nextOccurrence } from '~~/shared/recurrence'
import { offlineDb, readMeta, writeMeta, type OfflineConflict, type OutboxEntry } from '~/lib/offline-db'
import { createSerialRunner } from '~/lib/serial-runner'
import { outboxEntryListId } from '~/lib/offline-rejection'

export interface OfflineRejection {
    opId: string
    taskId: string
    listId: string | null
    code: SyncRejectionCode
    message: string
    at: string
}

interface SyncErrorLike {
    statusCode?: number
    statusMessage?: string
    message?: string
}

function nowIso(): string {
    return new Date().toISOString()
}

function newOpId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID()
    }
    return `op-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function cloneJson<T>(value: T): T {
    return value === undefined ? value : JSON.parse(JSON.stringify(value)) as T
}

function newId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID()
    }
    return `task-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/**
 * 离线镜像与 outbox：Dexie 保存当前用户快照，联网后按 cursor 增量同步。
 */
// eslint-disable-next-line max-lines-per-function -- 离线同步状态机集中管理锁 / outbox / SSE / 冲突，避免共享状态分散
export function useOfflineSync() {
    const syncing = useState<boolean>('offline-syncing', () => false)
    const online = useState<boolean>('offline-online', () => true)
    const conflicts = useState<OfflineConflict[]>('offline-conflicts', () => [])
    const rejections = useState<OfflineRejection[]>('offline-rejections', () => [])
    const revision = useState<number>('offline-revision', () => 0)
    const lastSyncedAt = useState<string>('offline-last-synced', () => '')
    const started = useState<boolean>('offline-started', () => false)
    const sseConnected = useState<boolean>('offline-sse-connected', () => false)
    const outboxEntries = useState<OutboxEntry[]>('offline-outbox', () => [])
    const staleOutbox = useState<OutboxEntry[]>('offline-stale-outbox', () => [])
    const lastSyncError = useState<string>('offline-last-error', () => '')

    const STALE_OUTBOX_MS = 24 * 60 * 60 * 1000
    let timer: ReturnType<typeof setInterval> | null = null
    let eventSource: EventSource | null = null
    let sseRetryTimer: ReturnType<typeof setTimeout> | null = null
    let sseRetryAttempt = 0
    let syncQueued = false

    function logSync(event: string, data: Record<string, unknown> = {}): void {
        if (import.meta.client) {
            // 结构化诊断日志：只记录事件、计数、cursor、状态码，不记录任务标题 / 备注。
            console.info('[sync]', JSON.stringify({ event, at: nowIso(), ...data }))
        }
    }

    async function refreshOutboxState(): Promise<void> {
        if (!import.meta.client) {
            return
        }
        const entries = await offlineDb.outbox.orderBy('createdAt').toArray()
        outboxEntries.value = entries
        const cutoff = Date.now() - STALE_OUTBOX_MS
        staleOutbox.value = entries.filter((entry) => {
            const created = Date.parse(entry.createdAt)
            return Number.isFinite(created) && created < cutoff
        })
    }

    async function markOutboxFailure(message: string): Promise<void> {
        const entries = await offlineDb.outbox.toArray()
        for (const entry of entries) {
            await offlineDb.outbox.put({
                ...entry,
                attempts: (entry.attempts ?? 0) + 1,
                lastAttemptAt: nowIso(),
                lastError: message,
            })
        }
        await refreshOutboxState()
    }

    async function applySnapshot(snapshot: SyncSnapshot): Promise<void> {
        await offlineDb.transaction('rw', offlineDb.lists, offlineDb.tasks, offlineDb.tags, offlineDb.meta, async () => {
            await offlineDb.lists.clear()
            await offlineDb.tasks.clear()
            await offlineDb.tags.clear()
            await offlineDb.lists.bulkPut(snapshot.lists)
            await offlineDb.tasks.bulkPut(snapshot.tasks)
            await offlineDb.tags.bulkPut(snapshot.tags)
            await writeMeta('cursor', snapshot.cursor)
        })
    }

    async function applyChange(change: SyncChange): Promise<void> {
        if (change.entity === 'task') {
            if (change.op === 'delete') {
                await offlineDb.tasks.delete(change.entityId)
                return
            }
            if (change.payload) {
                await offlineDb.tasks.put(change.payload as TaskDto)
            }
            return
        }
        if (change.entity === 'list') {
            if (change.op === 'delete') {
                const tasks = await offlineDb.tasks.where('listId').equals(change.entityId).toArray()
                await offlineDb.transaction('rw', offlineDb.lists, offlineDb.tasks, async () => {
                    await offlineDb.lists.delete(change.entityId)
                    await offlineDb.tasks.bulkDelete(tasks.map((task) => task.id))
                })
                return
            }
            if (change.payload) {
                await offlineDb.lists.put(change.payload as TodoListSummary)
            }
            return
        }
        if (change.entity === 'tag') {
            if (change.op === 'delete') {
                await offlineDb.tags.delete(change.entityId)
                return
            }
            if (change.payload) {
                await offlineDb.tags.put(change.payload as { id: string, name: string, color: string | null, taskCount: number })
            }
        }
    }

    async function applyChanges(changes: SyncChange[]): Promise<void> {
        for (const change of changes) {
            await applyChange(change)
        }
    }

    // 上报与丢弃共用同一把锁：避免用户点「返回列表」时，飞行中的 push 结果又写回被丢弃的队列。
    const runExclusive = createSerialRunner()

    function flushOutbox(): Promise<void> {
        return runExclusive(flushOutboxLocked)
    }

    async function flushOutboxLocked(): Promise<void> {
        const entries = await offlineDb.outbox.orderBy('createdAt').limit(100).toArray()
        if (!entries.length) {
            return
        }
        const ops: SyncOp[] = entries.map((entry) => ({
            opId: entry.opId,
            entity: entry.entity,
            action: entry.action,
            entityId: entry.entityId,
            baseVersion: entry.baseVersion,
            payload: entry.payload,
        }))
        const response = await $fetch<{ results: SyncOpResult[] }>('/api/sync/push', {
            method: 'POST',
            body: { ops },
        })
        const nextConflicts = [...conflicts.value]
        const nextRejections = [...rejections.value]
        let appliedCount = 0
        for (const result of response.results) {
            const entry = entries.find((item) => item.opId === result.opId)
            if (!entry) {
                continue
            }
            // 丢弃可能在上报过程中发生：条目已不在队列里就不再落任何结果。
            if (!(await offlineDb.outbox.get(result.opId))) {
                continue
            }
            if (result.status === 'applied' || result.status === 'duplicate') {
                if (entry.action === 'delete') {
                    await offlineDb.tasks.delete(entry.entityId)
                } else if (result.result) {
                    await offlineDb.tasks.put(result.result)
                }
                await offlineDb.outbox.delete(result.opId)
                appliedCount += 1
            } else if (result.status === 'conflict') {
                if (result.result) {
                    await offlineDb.tasks.put(result.result)
                }
                nextConflicts.push({
                    opId: result.opId,
                    taskId: entry.entityId,
                    local: entry.payload ?? null,
                    server: result.result as TaskDto,
                    at: nowIso(),
                })
                await offlineDb.outbox.delete(result.opId)
                appliedCount += 1
            } else {
                nextRejections.push({
                    opId: result.opId,
                    taskId: entry.entityId,
                    listId: outboxEntryListId(entry),
                    code: result.code ?? 'other',
                    message: result.message ?? '离线改动被服务器拒绝',
                    at: nowIso(),
                })
                await offlineDb.outbox.delete(result.opId)
            }
        }
        const hasNewRejection = nextRejections.length > rejections.value.length
        conflicts.value = nextConflicts
        rejections.value = nextRejections
        await writeMeta('conflicts', cloneJson(nextConflicts))
        await writeMeta('rejections', cloneJson(nextRejections))
        if (hasNewRejection) {
            // 被拒的创建 / 更新可能只存在于本地镜像，用服务端快照回滚假象。
            const snapshot = await $fetch<SyncSnapshot>('/api/sync/snapshot')
            await applySnapshot(snapshot)
            revision.value += 1
        } else if (appliedCount > 0) {
            revision.value += 1
        }
        await refreshOutboxState()
    }

    async function recoverSnapshot(reason: string): Promise<void> {
        const snapshot = await $fetch<SyncSnapshot>('/api/sync/snapshot')
        await applySnapshot(snapshot)
        revision.value += 1
        await flushOutbox()
        lastSyncedAt.value = nowIso()
        await writeMeta('lastSyncedAt', lastSyncedAt.value)
        logSync('snapshot', { reason, cursor: snapshot.cursor })
    }

    async function syncNow(): Promise<void> {
        if (!import.meta.client) {
            return
        }
        if (syncing.value) {
            syncQueued = true
            return
        }
        if (!navigator.onLine) {
            online.value = false
            return
        }
        online.value = true
        syncing.value = true
        lastSyncError.value = ''
        try {
            let cursor = await readMeta<number | null>('cursor', null)
            if (cursor === null) {
                await flushOutbox()
                const snapshot = await $fetch<SyncSnapshot>('/api/sync/snapshot')
                await applySnapshot(snapshot)
                cursor = snapshot.cursor
                revision.value += 1
                logSync('snapshot', { reason: 'initial', cursor })
            }
            for (let round = 0; round < 10; round += 1) {
                const response: SyncPullResponse = await $fetch<SyncPullResponse>('/api/sync/pull', {
                    query: { cursor, limit: 500 },
                })
                if (response.changes.length > 0) {
                    await applyChanges(response.changes)
                    revision.value += 1
                }
                cursor = response.cursor
                await writeMeta('cursor', cursor)
                if (!response.hasMore) {
                    break
                }
            }
            await flushOutbox()
            lastSyncedAt.value = nowIso()
            await writeMeta('lastSyncedAt', lastSyncedAt.value)
            logSync('synced', { cursor, sse: sseConnected.value })
        } catch (error) {
            const candidate = error as SyncErrorLike | null
            const statusCode = candidate?.statusCode
            if (statusCode === 410) {
                try {
                    await recoverSnapshot('cursor_410')
                } catch (recoveryError) {
                    lastSyncError.value = '快照恢复失败'
                    logSync('snapshot_error', { statusCode })
                    online.value = false
                    void recoveryError
                }
            } else if (statusCode === 401) {
                online.value = true
                logSync('unauthorized', { statusCode })
            } else {
                online.value = false
                lastSyncError.value = statusCode ? `HTTP ${statusCode}` : '网络错误'
                logSync('error', { statusCode: statusCode ?? 0 })
                if (!statusCode) {
                    await markOutboxFailure(lastSyncError.value)
                }
            }
        } finally {
            syncing.value = false
            await refreshOutboxState()
            if (syncQueued) {
                syncQueued = false
                void syncNow()
            }
        }
    }

    async function queueTaskCreate(listId: string, input: CreateTaskInput): Promise<TaskDto> {
        const now = nowIso()
        const task: TaskDto = {
            id: newId(),
            listId,
            title: input.title,
            notes: input.notes ?? null,
            status: 'todo',
            importance: input.importance ?? 0,
            dueAt: input.dueAt ?? null,
            dueTz: input.dueTz ?? null,
            scheduledStart: input.scheduledStart ?? null,
            scheduledEnd: input.scheduledEnd ?? null,
            myDayOn: input.myDayOn ?? null,
            rrule: input.rrule ?? null,
            rruleDtstart: input.rruleDtstart ?? null,
            tz: input.tz ?? null,
            nextOccurrenceAt: null,
            sortOrder: Date.now(),
            version: 0,
            createdAt: now,
            updatedAt: now,
            completedAt: null,
            assigneeType: null,
            assigneeId: null,
            steps: [],
            tags: [],
        }
        await offlineDb.tasks.put(task)
        await queueOp({
            opId: newOpId(),
            entity: 'task',
            action: 'create',
            entityId: task.id,
            listId,
            payload: { listId, ...input },
            createdAt: now,
        })
        return task
    }

    async function queueTaskUpdate(taskId: string, patch: UpdateTaskInput): Promise<TaskDto | null> {
        const existing = await offlineDb.tasks.get(taskId)
        if (!existing) {
            return null
        }
        let next: TaskDto = {
            ...existing,
            ...patch,
            updatedAt: nowIso(),
        }
        if (patch.status === 'done' && existing.rrule && existing.rruleDtstart && existing.tz) {
            const occurrenceAt = existing.nextOccurrenceAt ?? existing.dueAt ?? nowIso()
            const upcoming = nextOccurrence(existing.rrule, existing.rruleDtstart, existing.tz, occurrenceAt)
            if (upcoming) {
                next = { ...next, status: 'todo', dueAt: upcoming, nextOccurrenceAt: upcoming, completedAt: null }
            } else {
                next = { ...next, status: 'done', completedAt: nowIso(), nextOccurrenceAt: null, rrule: null, rruleDtstart: null }
            }
        } else if (patch.status === 'done') {
            next = { ...next, completedAt: existing.completedAt ?? nowIso() }
        } else if (patch.status) {
            next = { ...next, completedAt: null }
        }
        await offlineDb.tasks.put(next)
        await queueOp({
            opId: newOpId(),
            entity: 'task',
            action: 'update',
            entityId: taskId,
            listId: existing.listId,
            baseVersion: existing.version,
            payload: patch as Record<string, unknown>,
            createdAt: nowIso(),
        })
        return next
    }

    async function queueTaskDelete(taskId: string): Promise<void> {
        const existing = await offlineDb.tasks.get(taskId)
        await offlineDb.tasks.delete(taskId)
        await queueOp({
            opId: newOpId(),
            entity: 'task',
            action: 'delete',
            entityId: taskId,
            listId: existing?.listId,
            baseVersion: existing?.version,
            createdAt: nowIso(),
        })
    }

    async function queueOp(entry: OutboxEntry): Promise<void> {
        const pending = await offlineDb.outbox.toArray()
        const same = pending.find((item) => item.entityId === entry.entityId)
        if (!same) {
            await offlineDb.outbox.add(entry)
            await refreshOutboxState()
            return
        }
        if (same.action === 'create') {
            if (entry.action === 'delete') {
                await offlineDb.outbox.delete(same.opId)
                await refreshOutboxState()
                return
            }
            await offlineDb.outbox.put({
                ...same,
                payload: { ...(same.payload ?? {}), ...(entry.payload ?? {}) },
            })
            await refreshOutboxState()
            return
        }
        if (same.action === 'update' && entry.action === 'update') {
            await offlineDb.outbox.put({
                ...same,
                payload: { ...(same.payload ?? {}), ...(entry.payload ?? {}) },
            })
            await refreshOutboxState()
            return
        }
        await offlineDb.outbox.delete(same.opId)
        await offlineDb.outbox.add({ ...entry, opId: same.opId })
        await refreshOutboxState()
    }

    /**
     * 丢弃指定列表仍待同步的 outbox 条目（如成员被移除后无法再写入），其他列表保留。
     */
    function discardOutboxForLists(listIds: string[]): Promise<number> {
        return runExclusive(() => discardOutboxForListsLocked(listIds))
    }

    async function discardOutboxForListsLocked(listIds: string[]): Promise<number> {
        const targets = new Set(listIds.filter(Boolean))
        if (!targets.size) {
            return 0
        }
        const entries = await offlineDb.outbox.toArray()
        const opIds = entries
            .map((entry) => ({ entry, listId: outboxEntryListId(entry) }))
            .filter((item) => item.listId && targets.has(item.listId))
            .map((item) => item.entry.opId)
        rejections.value = rejections.value.filter((item) => !item.listId || !targets.has(item.listId))
        await writeMeta('rejections', cloneJson(rejections.value))
        if (opIds.length) {
            await offlineDb.outbox.bulkDelete(opIds)
        }
        await refreshOutboxState()
        return opIds.length
    }

    async function dismissRejections(): Promise<void> {
        rejections.value = []
        await writeMeta('rejections', [])
    }

    async function dismissConflicts(): Promise<void> {
        conflicts.value = []
        await writeMeta('conflicts', [])
    }

    async function retryConflict(opId: string): Promise<void> {
        const conflict = conflicts.value.find((item) => item.opId === opId)
        if (!conflict) {
            return
        }
        // Vue 响应式对象不能直接结构化克隆到 IndexedDB，先转成纯 JSON 数据。
        const local = conflict.local && typeof conflict.local === 'object'
            ? cloneJson(conflict.local as Record<string, unknown>)
            : {}
        const server = cloneJson(conflict.server)
        const entry: OutboxEntry = {
            opId: newOpId(),
            entity: 'task',
            action: 'update',
            entityId: conflict.taskId,
            baseVersion: server.version,
            payload: local,
            listId: server.listId,
            createdAt: nowIso(),
        }
        await offlineDb.tasks.put(cloneJson({ ...server, ...local }) as TaskDto)
        await offlineDb.outbox.add(entry)
        const next = conflicts.value.filter((item) => item.opId !== opId)
        conflicts.value = next
        await writeMeta('conflicts', cloneJson(next))
        await refreshOutboxState()
        revision.value += 1
        await syncNow()
    }

    async function dismissConflict(opId: string): Promise<void> {
        const next = conflicts.value.filter((item) => item.opId !== opId)
        conflicts.value = next
        await writeMeta('conflicts', cloneJson(next))
    }

    function clearSseRetry(): void {
        if (sseRetryTimer) {
            clearTimeout(sseRetryTimer)
            sseRetryTimer = null
        }
    }

    function connectSse(): void {
        if (!import.meta.client || typeof EventSource === 'undefined') {
            return
        }
        if (eventSource && eventSource.readyState !== EventSource.CLOSED) {
            return
        }
        clearSseRetry()
        const source = new EventSource('/api/sync/stream')
        eventSource = source
        source.onopen = () => {
            sseConnected.value = true
            sseRetryAttempt = 0
            logSync('sse_open')
        }
        source.addEventListener('ready', () => {
            sseConnected.value = true
            lastSyncError.value = ''
            void syncNow()
        })
        source.addEventListener('change', () => {
            void syncNow()
        })
        source.addEventListener('ping', () => {
            sseConnected.value = true
        })
        source.onerror = () => {
            if (sseConnected.value) {
                logSync('sse_error')
            }
            sseConnected.value = false
            if (eventSource === source) {
                eventSource = null
                source.close()
                clearSseRetry()
                const delayMs = Math.min(1500 * 2 ** sseRetryAttempt, 30_000)
                sseRetryAttempt += 1
                sseRetryTimer = setTimeout(() => {
                    sseRetryTimer = null
                    if (started.value && navigator.onLine) {
                        connectSse()
                    }
                }, delayMs)
            }
        }
    }

    function disconnectSse(): void {
        clearSseRetry()
        eventSource?.close()
        eventSource = null
        sseConnected.value = false
    }

    function handleOnline(): void {
        online.value = true
        connectSse()
        void syncNow()
    }

    function handleOffline(): void {
        online.value = false
    }

    function handleVisibility(): void {
        if (document.visibilityState === 'visible' && navigator.onLine) {
            connectSse()
            void syncNow()
            void refreshOutboxState()
        }
    }

    function start(): void {
        if (!import.meta.client || started.value) {
            return
        }
        started.value = true
        online.value = navigator.onLine
        window.addEventListener('online', handleOnline)
        window.addEventListener('offline', handleOffline)
        document.addEventListener('visibilitychange', handleVisibility)
        connectSse()
        timer ??= setInterval(() => {
            if (navigator.onLine && document.visibilityState === 'visible' && !sseConnected.value) {
                void syncNow()
            }
        }, 3000)
        void readMeta('conflicts', []).then((value) => {
            conflicts.value = value as OfflineConflict[]
        })
        void readMeta('rejections', []).then((value) => {
            rejections.value = value as OfflineRejection[]
        })
        void refreshOutboxState()
        void syncNow()
    }

    function stop(): void {
        if (timer) {
            clearInterval(timer)
            timer = null
        }
        disconnectSse()
        started.value = false
        window.removeEventListener('online', handleOnline)
        window.removeEventListener('offline', handleOffline)
        document.removeEventListener('visibilitychange', handleVisibility)
    }

    return {
        syncing,
        online,
        conflicts,
        rejections,
        revision,
        lastSyncedAt,
        sseConnected,
        outboxEntries,
        staleOutbox,
        lastSyncError,
        start,
        stop,
        syncNow,
        refreshOutboxState,
        recoverSnapshot,
        queueTaskCreate,
        queueTaskUpdate,
        queueTaskDelete,
        applySnapshot,
        discardOutboxForLists,
        dismissConflicts,
        retryConflict,
        dismissConflict,
        dismissRejections,
    }
}
