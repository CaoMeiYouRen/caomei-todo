import type { DataSource, EntityManager } from 'typeorm'
import { publishSyncChange } from './events'

export type ChangeEntity = 'list' | 'list_group' | 'task' | 'step' | 'tag' | 'reminder'
export type ChangeOp = 'create' | 'update' | 'delete' | 'restore'

interface ChangeInput {
    entity: ChangeEntity
    entityId: string
    op: ChangeOp
    actorId: string
    /** 显式指定所属列表；移动任务等场景需要给旧列表补事件。 */
    listId?: string
    payload?: unknown
}

async function resolveListId(
    dataSource: DataSource | EntityManager,
    entity: ChangeEntity,
    entityId: string,
): Promise<string | null> {
    switch (entity) {
        case 'list':
            return entityId
        case 'task': {
            const rows: Array<{ list_id: string }> = await dataSource.query(
                'SELECT list_id FROM tasks WHERE id = ?',
                [entityId],
            )
            return rows[0]?.list_id ?? null
        }
        case 'step': {
            const rows: Array<{ list_id: string }> = await dataSource.query(
                `SELECT t.list_id FROM task_steps s JOIN tasks t ON t.id = s.task_id WHERE s.id = ?`,
                [entityId],
            )
            return rows[0]?.list_id ?? null
        }
        case 'reminder': {
            const rows: Array<{ list_id: string }> = await dataSource.query(
                `SELECT t.list_id FROM reminders r JOIN tasks t ON t.id = r.task_id WHERE r.id = ?`,
                [entityId],
            )
            return rows[0]?.list_id ?? null
        }
        default:
            return null
    }
}

/**
 * 写入变更日志；pull 按 seq 增量同步，共享列表按 list_id 过滤可见性。
 */
export async function logChange(
    dataSource: DataSource | EntityManager,
    input: ChangeInput,
): Promise<void> {
    const listId = input.listId === undefined
        ? await resolveListId(dataSource, input.entity, input.entityId)
        : input.listId
    await dataSource.query(
        `INSERT INTO change_log (entity, entity_id, list_id, op, actor_type, actor_id, at, payload)
         VALUES (?, ?, ?, ?, 'user', ?, ?, ?)`,
        [
            input.entity,
            input.entityId,
            listId,
            input.op,
            input.actorId,
            new Date().toISOString(),
            input.payload === undefined ? null : JSON.stringify(input.payload),
        ],
    )
    // 事务提交前也发送信号：客户端稍后 pull 会按数据库当前可见内容过滤，不会泄露未提交数据。
    publishSyncChange()
}
