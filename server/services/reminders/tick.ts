import type { DataSource } from 'typeorm'
import { writeDailyMirror } from '../export/markdown'
import { purgeListInvites } from '../lists/invites'
import { runShareNotificationTick } from '../share-notifications'
import { cleanupExpiredAttachments } from '../attachments/cleanup'
import { purgeExpiredTrash } from '../trash/cleanup'
import { sweepOrphanBackgrounds } from '../list-backgrounds'
import { safeRecord } from '../ai/audit'
import { logEvent } from '../../utils/log'
import { cleanupExpiredChangeLogs } from '../sync/change-log'
import { createDefaultDispatcher } from './dispatch'
import { cleanupExpiredFires, cleanupStaleSubscriptions } from './maintenance'
import { materializeRemindersForTasks, MATERIALIZE_DAYS } from './materialize'
import type { DispatchResult, FireDispatcher, ReminderFireRow } from './types'

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_LIMIT = 20
const EXTEND_BATCH = 100
const EXTENSION_HORIZON_DAYS = MATERIALIZE_DAYS - 1
const MAX_ATTEMPTS = 3
const RETRY_BASE_SECONDS = 30
const RETRY_MAX_SECONDS = 900
const SENDING_TIMEOUT_MS = 5 * 60 * 1000

export interface ReminderTickResult {
    materialized: number
    scanned: number
    claimed: number
    sent: number
    failed: number
    cleaned: number
    recovered: number
    invitesPurged: number
    shareNotified: number
    attachmentsPurged: number
    backgroundsSwept: number
    trashPurged: number
    changeLogsPurged: number
}

let lastTickAt: string | null = null

export function getLastTickAt(): string | null {
    return lastTickAt
}

export interface ReminderTickOptions {
    now?: Date
    limit?: number
    dispatcher?: FireDispatcher
    storageDir?: string
    backgroundsDir?: string
    changeLogRetentionDays?: number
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

async function recoverStuckFires(dataSource: DataSource, now: Date): Promise<number> {
    const threshold = new Date(now.getTime() - SENDING_TIMEOUT_MS).toISOString()
    const nextAttemptAt = new Date(now.getTime() + RETRY_BASE_SECONDS * 1000).toISOString()
    const runner = dataSource.createQueryRunner()
    await runner.connect()
    try {
        const result = await runner.query(
            `UPDATE reminder_fires
             SET state = 'failed',
                 next_attempt_at = CASE WHEN attempts >= ? THEN NULL ELSE ? END,
                 last_error = '发送超时'
             WHERE state = 'sending' AND claimed_at IS NOT NULL AND claimed_at < ?`,
            [MAX_ATTEMPTS, nextAttemptAt, threshold],
            true,
        ) as { affected?: number }
        return Number(result.affected ?? 0)
    } finally {
        await runner.release()
    }
}

async function selectDueFires(dataSource: DataSource, now: Date, limit: number): Promise<ReminderFireRow[]> {
    const nowIso = now.toISOString()
    return dataSource.query(
        `SELECT id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts, next_attempt_at
         FROM reminder_fires
         WHERE (state = 'pending' AND fire_at <= ?)
            OR (state = 'failed' AND next_attempt_at IS NOT NULL AND next_attempt_at <= ?)
         ORDER BY COALESCE(next_attempt_at, fire_at) ASC
         LIMIT ?`,
        [nowIso, nowIso, limit],
    ) as Promise<ReminderFireRow[]>
}

async function claimFire(dataSource: DataSource, fireId: string, now: Date): Promise<boolean> {
    const runner = dataSource.createQueryRunner()
    await runner.connect()
    try {
        const nowIso = now.toISOString()
        const result = await runner.query(
            `UPDATE reminder_fires
             SET state = 'sending', claimed_at = ?, attempts = attempts + 1, next_attempt_at = NULL
             WHERE id = ?
               AND ((state = 'pending' AND fire_at <= ?)
                 OR (state = 'failed' AND next_attempt_at IS NOT NULL AND next_attempt_at <= ?))`,
            [nowIso, fireId, nowIso, nowIso],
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

function retryDelaySeconds(attempts: number): number {
    return Math.min(RETRY_BASE_SECONDS * 2 ** Math.max(0, attempts - 1), RETRY_MAX_SECONDS)
}

interface FailureState {
    fireId: string
    now: Date
    attempts: number
    message: string
    retryable: boolean | undefined
}

async function markFailed(dataSource: DataSource, failure: FailureState): Promise<void> {
    const shouldRetry = failure.retryable !== false && failure.attempts < MAX_ATTEMPTS
    const nextAttemptAt = shouldRetry
        ? new Date(failure.now.getTime() + retryDelaySeconds(failure.attempts) * 1000).toISOString()
        : null
    await dataSource.query(
        'UPDATE reminder_fires SET state = \'failed\', last_error = ?, next_attempt_at = ? WHERE id = ?',
        [failure.message, nextAttemptAt, failure.fireId],
    )
}

/**
 * 提醒 tick：延窗 → 扫描 → claim → 投递 → 回写，并顺带清理终态 fire 与过期邀请码。
 *
 * 清理失败只记录告警，不阻塞提醒投递。
 */
export async function runReminderTick(
    dataSource: DataSource,
    options: ReminderTickOptions = {},
): Promise<ReminderTickResult> {
    const now = options.now ?? new Date()
    lastTickAt = now.toISOString()
    const limit = options.limit ?? DEFAULT_LIMIT
    const dispatcher = options.dispatcher ?? createDefaultDispatcher(dataSource)
    const materialized = await extendReminderWindow(dataSource, now)
    const recovered = await recoverStuckFires(dataSource, now)
    const cleanup = await cleanupExpiredFires(dataSource, now)
    const staleSubscriptions = await cleanupStaleSubscriptions(dataSource, now)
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
        const attempts = Number(fire.attempts) + 1
        let result: DispatchResult
        try {
            result = await dispatcher({ ...fire, state: 'sending', attempts })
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
            await markFailed(dataSource, {
                fireId: fire.id,
                now,
                attempts,
                message: result.error ?? '投递失败',
                retryable: result.retryable,
            })
            failed += 1
        }
    }
    await writeDailyMirror(dataSource, now)
    let invitesPurged = 0
    try {
        invitesPurged = await purgeListInvites(dataSource, undefined, now)
    } catch (error) {
        // 邀请清理失败不阻塞提醒 tick，但要留下可观测告警。
        console.warn('[invite-purge] 清理失败', error instanceof Error ? error.message : error)
        invitesPurged = 0
    }
    let shareNotified = 0
    try {
        shareNotified = (await runShareNotificationTick(dataSource, now)).sent
    } catch (error) {
        console.warn('[share-notification] 聚合失败', error instanceof Error ? error.message : error)
    }
    let attachmentsPurged = 0
    try {
        attachmentsPurged = (await cleanupExpiredAttachments(dataSource, now, { storageDir: options.storageDir })).deleted
    } catch (error) {
        console.warn('[attachment-cleanup] 清理失败', error instanceof Error ? error.message : error)
    }
    let backgroundsSwept = 0
    try {
        backgroundsSwept = (await sweepOrphanBackgrounds(dataSource, { dir: options.backgroundsDir })).deleted
    } catch (error) {
        console.warn('[list-background-cleanup] 孤儿对账失败', error instanceof Error ? error.message : error)
    }
    let trashPurged = 0
    try {
        const purged = await purgeExpiredTrash(dataSource, now)
        trashPurged = purged.tasks + purged.lists + purged.groups + purged.tags + purged.steps
        const total = purged.tasks + purged.lists + purged.groups + purged.tags + purged.steps
        if (total > 0) {
            await safeRecord(dataSource, {
                actorType: 'system',
                actorId: null,
                action: 'trash_purge',
                entity: 'maintenance',
                entityId: null,
                meta: {
                    cutoff: purged.cutoff,
                    retentionDays: purged.retentionDays,
                    tasks: purged.tasks,
                    cascadedTasks: purged.cascadedTasks,
                    lists: purged.lists,
                    groups: purged.groups,
                    tags: purged.tags,
                    steps: purged.steps,
                },
            })
        }
    } catch (error) {
        console.warn('[trash-cleanup] 清理失败', error instanceof Error ? error.message : error)
    }
    let changeLogsPurged = 0
    try {
        const cleanedLogs = await cleanupExpiredChangeLogs(dataSource, now, options.changeLogRetentionDays)
        changeLogsPurged = cleanedLogs.deleted
        if (changeLogsPurged > 0) {
            await safeRecord(dataSource, {
                actorType: 'system',
                actorId: null,
                action: 'change_log_purge',
                entity: 'maintenance',
                entityId: null,
                meta: {
                    cutoff: cleanedLogs.cutoff,
                    retentionDays: cleanedLogs.retentionDays,
                    deleted: changeLogsPurged,
                    batches: cleanedLogs.batches,
                    truncated: cleanedLogs.truncated,
                },
            })
            logEvent('info', 'sync', '清理过期同步变更日志', {
                deleted: changeLogsPurged,
                retentionDays: cleanedLogs.retentionDays,
                batches: cleanedLogs.batches,
                truncated: cleanedLogs.truncated,
            })
        }
    } catch (error) {
        console.warn('[change-log-cleanup] 清理失败', error instanceof Error ? error.message : error)
    }
    if (claimed > 0 || failed > 0 || materialized > 0) {
        logEvent(failed > 0 ? 'warn' : 'info', 'reminders', '提醒 tick 处理完成', {
            materialized,
            scanned: due.length,
            claimed,
            sent,
            failed,
        })
    }
    return {
        materialized,
        scanned: due.length,
        claimed,
        sent,
        failed,
        cleaned: cleanup.deleted + cleanup.skipped + staleSubscriptions,
        recovered,
        invitesPurged,
        shareNotified,
        attachmentsPurged,
        backgroundsSwept,
        trashPurged,
        changeLogsPurged,
    }
}
