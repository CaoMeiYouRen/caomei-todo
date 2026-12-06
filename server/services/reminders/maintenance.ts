import type { DataSource } from 'typeorm'

const DAY_MS = 24 * 60 * 60 * 1000
const LATE_PENDING_GRACE_MS = DAY_MS
const TERMINAL_RETENTION_DAYS = 90
const TERMINAL_STATES = '\'sent\', \'acked\', \'cancelled\', \'skipped\', \'failed\''

export interface CleanupResult {
    skipped: number
    deleted: number
}

/**
 * 30 天未续订的订阅清理；多设备互不影响。
 */
export async function cleanupStaleSubscriptions(dataSource: DataSource, now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - 30 * DAY_MS).toISOString()
    const runner = dataSource.createQueryRunner()
    await runner.connect()
    try {
        const result = await runner.query(
            'DELETE FROM push_subscriptions WHERE last_seen_at < ?',
            [cutoff],
            true,
        ) as { affected?: number }
        return Number(result.affected ?? 0)
    } finally {
        await runner.release()
    }
}

/**
 * 过期 pending 标记 skipped；90 天前的终态 fire 清理。
 *
 * 宽限 24 小时，避免 cron 短暂停摆后把本应补发的提醒整批丢掉。
 */
export async function cleanupExpiredFires(dataSource: DataSource, now: Date): Promise<CleanupResult> {
    const pendingCutoff = new Date(now.getTime() - LATE_PENDING_GRACE_MS).toISOString()
    const terminalCutoff = new Date(now.getTime() - TERMINAL_RETENTION_DAYS * DAY_MS).toISOString()
    const runner = dataSource.createQueryRunner()
    await runner.connect()
    try {
        const skippedResult = await runner.query(
            `UPDATE reminder_fires
             SET state = 'skipped', last_error = '过期未发送', next_attempt_at = NULL
             WHERE state = 'pending' AND fire_at < ?`,
            [pendingCutoff],
            true,
        ) as { affected?: number }
        const deletedResult = await runner.query(
            `DELETE FROM reminder_fires
             WHERE state IN (${TERMINAL_STATES}) AND fire_at < ?`,
            [terminalCutoff],
            true,
        ) as { affected?: number }
        return {
            skipped: Number(skippedResult.affected ?? 0),
            deleted: Number(deletedResult.affected ?? 0),
        }
    } finally {
        await runner.release()
    }
}
