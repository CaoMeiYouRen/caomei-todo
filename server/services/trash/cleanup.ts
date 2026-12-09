import type { DataSource, EntityManager } from 'typeorm'
import { removeListBackgroundFile } from '../list-backgrounds'

export interface TrashCleanupResult {
    tasks: number
    lists: number
    groups: number
    tags: number
    steps: number
    cascadedTasks: number
    cutoff: string
    retentionDays: number
    dryRun: boolean
}

function retentionDays(): number {
    const raw = Number(process.env.TRASH_RETENTION_DAYS ?? 30)
    return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 30
}

function cutoffOf(now: Date, keepDays: number): string {
    return new Date(now.getTime() - keepDays * 24 * 3_600_000).toISOString()
}

async function count(manager: DataSource | EntityManager, sql: string, params: unknown[]): Promise<number> {
    const rows: Array<{ count: number }> = await manager.query(sql, params)
    return Number(rows[0]?.count ?? 0)
}

/**
 * 物理清理超过保留期的回收站数据；dryRun 只统计不写库。
 *
 * 过期列表会级联删除其全部任务，cascadedTasks 单独计数以便审计对账。
 */
export async function purgeExpiredTrash(
    dataSource: DataSource,
    now = new Date(),
    keepDays = retentionDays(),
    options: { dryRun?: boolean, backgroundDir?: string } = {},
): Promise<TrashCleanupResult> {
    const days = Number.isFinite(keepDays) && keepDays >= 1 ? Math.floor(keepDays) : 30
    const cutoff = cutoffOf(now, days)
    const dryRun = options.dryRun === true

    if (dryRun) {
        const direct = await count(dataSource, 'SELECT COUNT(*) AS count FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff])
        const cascaded = await count(
            dataSource,
            `SELECT COUNT(*) AS count FROM tasks
             WHERE list_id IN (SELECT id FROM lists WHERE deleted_at IS NOT NULL AND deleted_at <= ?)
               AND NOT (deleted_at IS NOT NULL AND deleted_at <= ?)`,
            [cutoff, cutoff],
        )
        return {
            tasks: direct + cascaded,
            lists: await count(dataSource, 'SELECT COUNT(*) AS count FROM lists WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff]),
            groups: await count(dataSource, 'SELECT COUNT(*) AS count FROM list_groups WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff]),
            tags: await count(dataSource, 'SELECT COUNT(*) AS count FROM tags WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff]),
            steps: await count(
                dataSource,
                `SELECT COUNT(*) AS count FROM task_steps s
                 WHERE s.deleted_at IS NOT NULL AND s.deleted_at <= ?
                   AND s.task_id NOT IN (
                       SELECT id FROM tasks
                       WHERE (deleted_at IS NOT NULL AND deleted_at <= ?)
                          OR list_id IN (SELECT id FROM lists WHERE deleted_at IS NOT NULL AND deleted_at <= ?)
                   )`,
                [cutoff, cutoff, cutoff],
            ),
            cascadedTasks: cascaded,
            cutoff,
            retentionDays: days,
            dryRun: true,
        }
    }

    const removedBackgrounds: string[] = []
    const result = await dataSource.transaction(async (manager) => {
        const direct = await count(manager, 'SELECT COUNT(*) AS count FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff])
        await manager.query('DELETE FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff])
        const cascaded = await count(
            manager,
            'SELECT COUNT(*) AS count FROM tasks WHERE list_id IN (SELECT id FROM lists WHERE deleted_at IS NOT NULL AND deleted_at <= ?)',
            [cutoff],
        )
        const expiredLists = await manager.query(
            'SELECT background_key FROM lists WHERE deleted_at IS NOT NULL AND deleted_at <= ? AND background_key IS NOT NULL',
            [cutoff],
        ) as Array<{ background_key: string }>
        removedBackgrounds.push(...expiredLists.map((row) => row.background_key))
        const lists = await manager.query('DELETE FROM lists WHERE deleted_at IS NOT NULL AND deleted_at <= ? RETURNING id', [cutoff]) as Array<{ id: string }>
        const groups = await manager.query('DELETE FROM list_groups WHERE deleted_at IS NOT NULL AND deleted_at <= ? RETURNING id', [cutoff]) as Array<{ id: string }>
        const tags = await manager.query('DELETE FROM tags WHERE deleted_at IS NOT NULL AND deleted_at <= ? RETURNING id', [cutoff]) as Array<{ id: string }>
        const steps = await manager.query('DELETE FROM task_steps WHERE deleted_at IS NOT NULL AND deleted_at <= ? RETURNING id', [cutoff]) as Array<{ id: string }>
        return {
            tasks: direct + cascaded,
            lists: lists.length,
            groups: groups.length,
            tags: tags.length,
            steps: steps.length,
            cascadedTasks: cascaded,
            cutoff,
            retentionDays: days,
            dryRun: false,
        }
    })

    // 文件删除放在事务提交后，避免回滚后文件已丢失。
    for (const key of removedBackgrounds) {
        await removeListBackgroundFile(key, { dir: options.backgroundDir })
    }
    return result
}
