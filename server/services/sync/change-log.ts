import type { DataSource, EntityManager } from 'typeorm'

export type ChangeEntity = 'list' | 'list_group' | 'task' | 'step' | 'tag' | 'reminder'
export type ChangeOp = 'create' | 'update' | 'delete' | 'restore'

interface ChangeInput {
    entity: ChangeEntity
    entityId: string
    op: ChangeOp
    actorId: string
    payload?: unknown
}

/**
 * 写入变更日志；pull 按 seq 增量同步。
 */
export async function logChange(
    dataSource: DataSource | EntityManager,
    input: ChangeInput,
): Promise<void> {
    await dataSource.query(
        `INSERT INTO change_log (entity, entity_id, op, actor_type, actor_id, at, payload)
         VALUES (?, ?, ?, 'user', ?, ?, ?)`,
        [
            input.entity,
            input.entityId,
            input.op,
            input.actorId,
            new Date().toISOString(),
            input.payload === undefined ? null : JSON.stringify(input.payload),
        ],
    )
}
