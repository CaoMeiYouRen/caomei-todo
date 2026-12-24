import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { SyncChange, SyncOpResult, SyncPullResponse, SyncSnapshot } from '../../../shared/types/sync'
import { createTaskSchema, updateTaskSchema } from '../../../shared/validation/tasks'
import { createTask, deleteTask, getTask, listTasks, updateTask, withoutTaskRole } from '../tasks'
import { getList, listLists } from '../lists'
import { listTags } from '../tags'
import { getTaskAccess } from '../lists/access'
import type { SyncOpInput } from '../../../shared/validation/sync'

interface ClientOpRow {
    user_id: string
    result: string | null
}

function rejectionCodeOf(error: unknown): 'forbidden' | 'not_found' | 'invalid' | 'other' {
    const statusCode = (error as { statusCode?: number }).statusCode
    if (statusCode === 403) {
        return 'forbidden'
    }
    if (statusCode === 404) {
        return 'not_found'
    }
    if (statusCode === 400) {
        return 'invalid'
    }
    return 'other'
}

function messageOf(error: unknown): string {
    const candidate = error as { message?: string, statusMessage?: string }
    return candidate.message || candidate.statusMessage || '操作失败'
}

function cursorExpired(): never {
    throw createError({
        statusCode: 410,
        message: '同步游标已过期，请重新拉取快照',
        data: { code: 'sync_cursor_expired' },
    })
}

async function assertCursorNotExpired(dataSource: DataSource, cursor: number): Promise<void> {
    if (cursor === 0) {
        return
    }
    const rows: Array<{ minSeq: number | null, maxSeq: number | null }> = await dataSource.query(
        'SELECT MIN(seq) AS minSeq, MAX(seq) AS maxSeq FROM change_log',
    )
    const minSeq = rows[0]?.minSeq === null || rows[0]?.minSeq === undefined ? null : Number(rows[0].minSeq)
    const maxSeq = rows[0]?.maxSeq === null || rows[0]?.maxSeq === undefined ? null : Number(rows[0].maxSeq)
    // 日志被清空 / 裁剪，或 cursor 落在未来（数据库重置）：要求全量 snapshot。
    if (minSeq === null || maxSeq === null || cursor > maxSeq || cursor < minSeq - 1) {
        cursorExpired()
    }
}

export async function pullChanges(
    dataSource: DataSource,
    ownerId: string,
    cursor: number,
    limit: number,
): Promise<SyncPullResponse> {
    await assertCursorNotExpired(dataSource, cursor)
    const rows: Array<{
        seq: number
        entity: SyncChange['entity']
        entity_id: string
        list_id: string | null
        op: SyncChange['op']
        payload: string | null
    }> = await dataSource.query(
        `SELECT seq, entity, entity_id, list_id, op, payload
         FROM change_log
         WHERE seq > ? AND (
             actor_id = ?
             OR list_id IN (
                 SELECT l.id FROM lists l WHERE l.owner_id = ?
                 UNION
                 SELECT m.list_id FROM list_members m
                 WHERE m.principal_type = 'user' AND m.principal_id = ? AND m.deleted_at IS NULL
             )
         )
         ORDER BY seq ASC
         LIMIT ?`,
        [cursor, ownerId, ownerId, ownerId, limit + 1],
    )
    const hasMore = rows.length > limit
    const page = hasMore ? rows.slice(0, limit) : rows
    const changes: SyncChange[] = []
    for (const row of page) {
        let payload: unknown = row.payload ? JSON.parse(row.payload) : null
        // 批量 / 排序 / 标签等写路径只记实体 ID，pull 时补齐当前快照，避免成员端拉不到状态。
        if (payload === null && row.entity === 'task' && (row.op === 'update' || row.op === 'create')) {
            try {
                payload = withoutTaskRole(await getTask(dataSource, ownerId, row.entity_id))
            } catch {
                payload = null
            }
        }
        if (row.entity === 'list' && row.op !== 'delete' && row.list_id) {
            // 列表载荷按接收者视角重算，避免下发 owner 的 role / groupId。
            try {
                payload = await getList(dataSource, ownerId, row.list_id)
            } catch {
                payload = null
            }
        }
        changes.push({
            seq: Number(row.seq),
            entity: row.entity,
            entityId: row.entity_id,
            op: row.op,
            payload,
        })
    }
    return {
        cursor: page.length ? Number(page[page.length - 1]?.seq) : cursor,
        hasMore,
        changes,
    }
}

async function cachedOp(dataSource: DataSource, opId: string): Promise<ClientOpRow | null> {
    const rows: ClientOpRow[] = await dataSource.query(
        'SELECT user_id, result FROM client_ops WHERE op_id = ?',
        [opId],
    )
    return rows[0] ?? null
}

async function saveOp(dataSource: DataSource, ownerId: string, op: SyncOpInput, result: SyncOpResult): Promise<void> {
    await dataSource.query(
        `INSERT INTO client_ops (op_id, user_id, entity, entity_id, applied_at, result)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [op.opId, ownerId, op.entity, op.entityId, new Date().toISOString(), JSON.stringify(result)],
    )
}

export async function pushOps(
    dataSource: DataSource,
    ownerId: string,
    ops: SyncOpInput[],
): Promise<SyncOpResult[]> {
    const results: SyncOpResult[] = []
    for (const op of ops) {
        const cached = await cachedOp(dataSource, op.opId)
        if (cached) {
            if (cached.user_id !== ownerId) {
                results.push({ opId: op.opId, status: 'rejected', message: 'opId 已被其他用户使用' })
                continue
            }
            const result = cached.result
                ? JSON.parse(cached.result) as SyncOpResult
                : { opId: op.opId, status: 'applied' as const }
            if (result.status === 'conflict' || result.status === 'rejected') {
                // 非成功结果重放仍返回原状态，避免客户端误当成功而丢弃冲突 / 拒绝记录。
                results.push({ ...result, opId: op.opId })
                continue
            }
            results.push({ ...result, status: 'duplicate' })
            continue
        }

        let result: SyncOpResult
        try {
            if (op.action === 'create') {
                const payload = op.payload ?? {}
                const listId = typeof payload.listId === 'string' ? payload.listId : ''
                if (!listId) {
                    throw new Error('create 需要 listId')
                }
                const rest: Record<string, unknown> = { ...payload }
                delete rest.listId
                const parsed = createTaskSchema.safeParse(rest)
                if (!parsed.success) {
                    throw createError({ statusCode: 400, message: parsed.error.issues[0]?.message ?? '任务参数无效' })
                }
                const task = await createTask(dataSource, ownerId, listId, parsed.data, { id: op.entityId })
                result = { opId: op.opId, status: 'applied', result: task }
            } else if (op.action === 'update') {
                const current = await getTask(dataSource, ownerId, op.entityId)
                if (op.baseVersion !== undefined && op.baseVersion !== current.version) {
                    result = {
                        opId: op.opId,
                        status: 'conflict',
                        result: current,
                        message: '版本冲突，服务端记录已更新',
                    }
                } else {
                    const parsed = updateTaskSchema.safeParse(op.payload ?? {})
                    if (!parsed.success) {
                        throw createError({ statusCode: 400, message: parsed.error.issues[0]?.message ?? '任务参数无效' })
                    }
                    const task = await updateTask(dataSource, ownerId, op.entityId, parsed.data)
                    result = { opId: op.opId, status: 'applied', result: task }
                }
            } else {
                const { task } = await getTaskAccess(dataSource, ownerId, op.entityId, 'editor', { includeDeleted: true })
                if (!task.deleted_at) {
                    await deleteTask(dataSource, ownerId, op.entityId)
                }
                result = { opId: op.opId, status: 'applied' }
            }
        } catch (error) {
            result = { opId: op.opId, status: 'rejected', message: messageOf(error), code: rejectionCodeOf(error) }
        }

        await saveOp(dataSource, ownerId, op, result)
        results.push(result)
    }
    return results
}

export async function buildSnapshot(dataSource: DataSource, ownerId: string): Promise<SyncSnapshot> {
    const lists = await listLists(dataSource, ownerId)
    const tasks = []
    for (const list of lists.lists) {
        tasks.push(...(await listTasks(dataSource, ownerId, list.id)).map(withoutTaskRole))
    }
    const cursorRows: Array<{ seq: number | null }> = await dataSource.query(
        `SELECT MAX(seq) AS seq FROM change_log
         WHERE actor_id = ? OR list_id IN (
             SELECT l.id FROM lists l WHERE l.owner_id = ?
             UNION
             SELECT m.list_id FROM list_members m
             WHERE m.principal_type = 'user' AND m.principal_id = ? AND m.deleted_at IS NULL
         )`,
        [ownerId, ownerId, ownerId],
    )
    return {
        cursor: Number(cursorRows[0]?.seq ?? 0),
        lists: lists.lists,
        tasks,
        tags: await listTags(dataSource, ownerId),
    }
}
