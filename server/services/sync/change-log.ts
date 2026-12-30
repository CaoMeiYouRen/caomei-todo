import type { DataSource, EntityManager } from 'typeorm'
import { resolveChangeLogRetentionDays } from '../../../shared/validation/env'
import { publishSyncChange } from './events'

const DAY_MS = 24 * 60 * 60 * 1000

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

export interface ChangeLogCleanupResult {
    deleted: number
    cutoff: string
    retentionDays: number
    batches: number
    truncated: boolean
}

export interface ChangeLogCleanupOptions {
    batchSize?: number
    maxBatches?: number
}

const CHANGE_LOG_CLEANUP_BATCH_SIZE = 1000
const CHANGE_LOG_CLEANUP_MAX_BATCHES = 100

/**
 * 按时间保留策略物理清理过期 change_log 行；保留期内与新行不动。
 *
 * 分批删除并在单个事务内执行：任一批失败整体回滚，重复调用幂等（第二遍删除 0 行）。
 * 不维护服务端 cursor 状态：客户端 cursor 早于清理后最老记录时，pull 仍按既有契约返回 410 并走 snapshot。
 */
export async function cleanupExpiredChangeLogs(
    dataSource: DataSource,
    now: Date,
    retentionDaysRaw: unknown = process.env.CHANGE_LOG_RETENTION_DAYS,
    options: ChangeLogCleanupOptions = {},
): Promise<ChangeLogCleanupResult> {
    const retentionDays = resolveChangeLogRetentionDays(retentionDaysRaw)
    const batchSize = Number.isInteger(options.batchSize) && Number(options.batchSize) > 0
        ? Number(options.batchSize)
        : CHANGE_LOG_CLEANUP_BATCH_SIZE
    const maxBatches = Number.isInteger(options.maxBatches) && Number(options.maxBatches) > 0
        ? Number(options.maxBatches)
        : CHANGE_LOG_CLEANUP_MAX_BATCHES
    const cutoff = new Date(now.getTime() - retentionDays * DAY_MS).toISOString()
    const runner = dataSource.createQueryRunner()
    await runner.connect()
    try {
        await runner.startTransaction()
        try {
            let deleted = 0
            let batches = 0
            let lastAffected = 0
            while (batches < maxBatches) {
                const result = await runner.query(
                    `DELETE FROM change_log
                     WHERE seq IN (
                         SELECT seq FROM change_log WHERE at < ? ORDER BY seq LIMIT ?
                     )`,
                    [cutoff, batchSize],
                    true,
                ) as { affected?: number }
                const affected = Number(result.affected ?? 0)
                lastAffected = affected
                if (affected <= 0) {
                    break
                }
                deleted += affected
                batches += 1
            }
            let truncated = false
            if (batches >= maxBatches && lastAffected >= batchSize) {
                const remaining = await runner.query(
                    'SELECT 1 AS remaining FROM change_log WHERE at < ? LIMIT 1',
                    [cutoff],
                ) as Array<{ remaining: number }>
                truncated = remaining.length > 0
            }
            await runner.commitTransaction()
            return { deleted, cutoff, retentionDays, batches, truncated }
        } catch (error) {
            await runner.rollbackTransaction()
            throw error
        }
    } finally {
        await runner.release()
    }
}
