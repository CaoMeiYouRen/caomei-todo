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

function newId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID()
    }
    return `task-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/**
 * 离线镜像与 outbox：Dexie 保存当前用户快照，联网后按 cursor 增量同步。
 */
export function useOfflineSync() {
    const syncing = useState<boolean>('offline-syncing', () => false)
    const online = useState<boolean>('offline-online', () => true)
    const conflicts = useState<OfflineConflict[]>('offline-conflicts', () => [])
    const rejections = useState<OfflineRejection[]>('offline-rejections', () => [])
    const revision = useState<number>('offline-revision', () => 0)
    const lastSyncedAt = useState<string>('offline-last-synced', () => '')
    const started = useState<boolean>('offline-started', () => false)

    let timer: ReturnType<typeof setInterval> | null = null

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
                if (result.result) {
                    await offlineDb.tasks.put(result.result)
                }
                await offlineDb.outbox.delete(result.opId)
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
        await writeMeta('conflicts', nextConflicts)
        await writeMeta('rejections', nextRejections)
        if (hasNewRejection) {
            // 被拒的创建 / 更新可能只存在于本地镜像，用服务端快照回滚假象。
            const snapshot = await $fetch<SyncSnapshot>('/api/sync/snapshot')
            await applySnapshot(snapshot)
            revision.value += 1
        }
    }

    async function syncNow(): Promise<void> {
        if (!import.meta.client || syncing.value) {
            return
        }
        if (!navigator.onLine) {
            online.value = false
            return
        }
        online.value = true
        syncing.value = true
        try {
            let cursor = await readMeta<number | null>('cursor', null)
            if (cursor === null) {
                await flushOutbox()
                const snapshot = await $fetch<SyncSnapshot>('/api/sync/snapshot')
                await applySnapshot(snapshot)
                cursor = snapshot.cursor
            }
            for (let round = 0; round < 10; round += 1) {
                const response: SyncPullResponse = await $fetch<SyncPullResponse>('/api/sync/pull', {
                    query: { cursor, limit: 500 },
                })
                await applyChanges(response.changes)
                cursor = response.cursor
                await writeMeta('cursor', cursor)
                if (!response.hasMore) {
                    break
                }
            }
            await flushOutbox()
            lastSyncedAt.value = nowIso()
            await writeMeta('lastSyncedAt', lastSyncedAt.value)
        } catch (error) {
            const candidate = error as SyncErrorLike | null
            if (candidate?.statusCode === 410) {
                const snapshot = await $fetch<SyncSnapshot>('/api/sync/snapshot')
                await applySnapshot(snapshot)
            } else if (candidate?.statusCode === 401) {
                online.value = true
            } else {
                online.value = false
            }
        } finally {
            syncing.value = false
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
            return
        }
        if (same.action === 'create') {
            if (entry.action === 'delete') {
                await offlineDb.outbox.delete(same.opId)
                return
            }
            await offlineDb.outbox.put({
                ...same,
                payload: { ...(same.payload ?? {}), ...(entry.payload ?? {}) },
            })
            return
        }
        if (same.action === 'update' && entry.action === 'update') {
            await offlineDb.outbox.put({
                ...same,
                payload: { ...(same.payload ?? {}), ...(entry.payload ?? {}) },
            })
            return
        }
        await offlineDb.outbox.delete(same.opId)
        await offlineDb.outbox.add({ ...entry, opId: same.opId })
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
        if (opIds.length) {
            await offlineDb.outbox.bulkDelete(opIds)
        }
        rejections.value = rejections.value.filter((item) => !item.listId || !targets.has(item.listId))
        await writeMeta('rejections', rejections.value)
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

    function handleOnline(): void {
        online.value = true
        void syncNow()
    }

    function handleOffline(): void {
        online.value = false
    }

    function handleVisibility(): void {
        if (document.visibilityState === 'visible' && navigator.onLine) {
            void syncNow()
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
        timer ??= setInterval(() => {
            if (navigator.onLine && document.visibilityState === 'visible') {
                void syncNow()
            }
        }, 3000)
        void readMeta('conflicts', []).then((value) => {
            conflicts.value = value as OfflineConflict[]
        })
        void readMeta('rejections', []).then((value) => {
            rejections.value = value as OfflineRejection[]
        })
        void syncNow()
    }

    function stop(): void {
        if (timer) {
            clearInterval(timer)
            timer = null
        }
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
        start,
        stop,
        syncNow,
        queueTaskCreate,
        queueTaskUpdate,
        queueTaskDelete,
        applySnapshot,
        discardOutboxForLists,
        dismissConflicts,
        dismissRejections,
    }
}
