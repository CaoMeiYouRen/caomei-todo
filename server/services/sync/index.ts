import type { DataSource } from 'typeorm'
import type { SyncChange, SyncOpResult, SyncPullResponse, SyncSnapshot } from '../../../shared/types/sync'
import { createTaskSchema, updateTaskSchema } from '../../../shared/validation/tasks'
import { createTask, deleteTask, getTask, listTasks, updateTask } from '../tasks'
import { listLists } from '../lists'
import { listTags } from '../tags'
import type { SyncOpInput } from '../../../shared/validation/sync'

interface ClientOpRow {
    user_id: string
    result: string | null
}

function messageOf(error: unknown): string {
    const candidate = error as { statusMessage?: string, message?: string }
    return candidate.statusMessage ?? candidate.message ?? '操作失败'
}

export async function pullChanges(
    dataSource: DataSource,
    ownerId: string,
    cursor: number,
    limit: number,
): Promise<SyncPullResponse> {
    const rows: Array<{
        seq: number
        entity: SyncChange['entity']
        entity_id: string
        op: SyncChange['op']
        payload: string | null
    }> = await dataSource.query(
        `SELECT seq, entity, entity_id, op, payload
         FROM change_log
         WHERE actor_id = ? AND seq > ?
         ORDER BY seq ASC
         LIMIT ?`,
        [ownerId, cursor, limit + 1],
    )
    const hasMore = rows.length > limit
    const page = hasMore ? rows.slice(0, limit) : rows
    return {
        cursor: page.length ? Number(page[page.length - 1]?.seq) : cursor,
        hasMore,
        changes: page.map((row) => ({
            seq: Number(row.seq),
            entity: row.entity,
            entityId: row.entity_id,
            op: row.op,
            payload: row.payload ? JSON.parse(row.payload) : null,
        })),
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
                    throw new Error(parsed.error.issues[0]?.message ?? '任务参数无效')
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
                        throw new Error(parsed.error.issues[0]?.message ?? '任务参数无效')
                    }
                    const task = await updateTask(dataSource, ownerId, op.entityId, parsed.data)
                    result = { opId: op.opId, status: 'applied', result: task }
                }
            } else {
                const rows: Array<{ id: string, deleted_at: string | null }> = await dataSource.query(
                    `SELECT t.id, t.deleted_at FROM tasks t
                     JOIN lists l ON l.id = t.list_id
                     WHERE t.id = ? AND l.owner_id = ?`,
                    [op.entityId, ownerId],
                )
                if (!rows[0]) {
                    throw new Error('任务不存在')
                }
                if (!rows[0].deleted_at) {
                    await deleteTask(dataSource, ownerId, op.entityId)
                }
                result = { opId: op.opId, status: 'applied' }
            }
        } catch (error) {
            result = { opId: op.opId, status: 'rejected', message: messageOf(error) }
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
        tasks.push(...await listTasks(dataSource, ownerId, list.id))
    }
    const cursorRows: Array<{ seq: number | null }> = await dataSource.query(
        'SELECT MAX(seq) AS seq FROM change_log WHERE actor_id = ?',
        [ownerId],
    )
    return {
        cursor: Number(cursorRows[0]?.seq ?? 0),
        lists: lists.lists,
        tasks,
        tags: await listTags(dataSource, ownerId),
    }
}
