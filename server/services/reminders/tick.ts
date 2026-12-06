import type { DataSource } from 'typeorm'
import { dispatchFire } from './dispatch'
import { materializeRemindersForTasks, MATERIALIZE_DAYS } from './materialize'
import type { DispatchResult, FireDispatcher, ReminderFireRow } from './types'

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_LIMIT = 20
const EXTEND_BATCH = 100
const EXTENSION_HORIZON_DAYS = MATERIALIZE_DAYS - 1

export interface ReminderTickResult {
    materialized: number
    scanned: number
    claimed: number
    sent: number
    failed: number
    cleaned: number
}

let lastTickAt: string | null = null

export function getLastTickAt(): string | null {
    return lastTickAt
}

export interface ReminderTickOptions {
    now?: Date
    limit?: number
    dispatcher?: FireDispatcher
}

/**
 * 只挑选真正需要延窗的任务：重复任务临近窗口末端、绝对时间进入窗口、或提醒还没有 fire。
 */
async function extendReminderWindow(dataSource: DataSource, now: Date): Promise<number> {
    const recurringThreshold = new Date(now.getTime() + EXTENSION_HORIZON_DAYS * DAY_MS).toISOString()
    const absoluteThreshold = new Date(now.getTime() + MATERIALIZE_DAYS * DAY_MS).toISOString()
    const rows = await dataSource.query(
        `SELECT DISTINCT r.task_id AS task_id
         FROM reminders r
         JOIN tasks t ON t.id = r.task_id
         WHERE r.enabled = 1
           AND t.deleted_at IS NULL
           AND t.status NOT IN ('done', 'cancelled')
           AND (
             (t.rrule IS NOT NULL AND t.next_occurrence_at IS NOT NULL
               AND NOT EXISTS (
                 SELECT 1 FROM reminder_fires f
                 WHERE f.task_id = t.id AND f.state = 'pending' AND f.fire_at > ?
               ))
             OR (r.anchor = 'absolute' AND r.absolute_at IS NOT NULL AND r.absolute_at <= ?
               AND NOT EXISTS (SELECT 1 FROM reminder_fires f WHERE f.reminder_id = r.id))
             OR (r.anchor IN ('due', 'scheduled_start')
               AND NOT EXISTS (SELECT 1 FROM reminder_fires f WHERE f.task_id = t.id))
           )
         ORDER BY r.task_id
         LIMIT ?`,
        [recurringThreshold, absoluteThreshold, EXTEND_BATCH],
    ) as Array<{ task_id: string }>
    if (rows.length === 0) {
        return 0
    }
    const result = await materializeRemindersForTasks(dataSource, rows.map((row) => row.task_id), { now })
    return result.inserted
}

async function selectDueFires(dataSource: DataSource, now: Date, limit: number): Promise<ReminderFireRow[]> {
    return dataSource.query(
        `SELECT id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts
         FROM reminder_fires
         WHERE state = 'pending' AND fire_at <= ?
         ORDER BY fire_at ASC
         LIMIT ?`,
        [now.toISOString(), limit],
    ) as Promise<ReminderFireRow[]>
}

async function claimFire(dataSource: DataSource, fireId: string, now: Date): Promise<boolean> {
    const runner = dataSource.createQueryRunner()
    await runner.connect()
    try {
        const result = await runner.query(
            `UPDATE reminder_fires
             SET state = 'sending', claimed_at = ?, attempts = attempts + 1
             WHERE id = ? AND state = 'pending'`,
            [now.toISOString(), fireId],
            true,
        ) as { affected?: number }
        return Number(result.affected ?? 0) === 1
    } finally {
        await runner.release()
    }
}

async function markSent(dataSource: DataSource, fireId: string, now: Date): Promise<void> {
    await dataSource.query(
        'UPDATE reminder_fires SET state = \'sent\', sent_at = ?, last_error = NULL WHERE id = ?',
        [now.toISOString(), fireId],
    )
}

async function markFailed(dataSource: DataSource, fireId: string, message: string): Promise<void> {
    await dataSource.query(
        'UPDATE reminder_fires SET state = \'failed\', last_error = ? WHERE id = ?',
        [message, fireId],
    )
}

/**
 * 提醒 tick：延窗 → 扫描 → claim → 投递 → 回写。
 *
 * 清理在 M2.2.3 接入；当前返回 cleaned=0。
 */
export async function runReminderTick(
    dataSource: DataSource,
    options: ReminderTickOptions = {},
): Promise<ReminderTickResult> {
    const now = options.now ?? new Date()
    lastTickAt = now.toISOString()
    const limit = options.limit ?? DEFAULT_LIMIT
    const dispatcher = options.dispatcher ?? dispatchFire
    const materialized = await extendReminderWindow(dataSource, now)
    const due = await selectDueFires(dataSource, now, limit)
    let claimed = 0
    let sent = 0
    let failed = 0
    for (const fire of due) {
        const claimedOk = await claimFire(dataSource, fire.id, now)
        if (!claimedOk) {
            continue
        }
        claimed += 1
        let result: DispatchResult
        try {
            result = await dispatcher({ ...fire, state: 'sending', attempts: Number(fire.attempts) + 1 })
        } catch (error) {
            result = {
                ok: false,
                error: error instanceof Error ? error.message : '投递失败',
                retryable: false,
            }
        }
        if (result.ok) {
            await markSent(dataSource, fire.id, now)
            sent += 1
        } else {
            await markFailed(dataSource, fire.id, result.error ?? '投递失败')
            failed += 1
        }
    }
    return { materialized, scanned: due.length, claimed, sent, failed, cleaned: 0 }
}
