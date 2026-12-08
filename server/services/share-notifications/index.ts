import type { DataSource } from 'typeorm'
import { uuidv7 } from '../../utils/id'
import type { DispatchResult } from '../reminders/types'
import { sendSharePushToUser } from '../push/webpush'

const PREFERENCE_KEY = 'share_notifications'
const AGGREGATION_MS = 5 * 60 * 1000
const MAX_ATTEMPTS = 3
const RETENTION_DAYS = 30

export type ShareTaskAction = 'create' | 'complete' | 'delete'

export interface ShareTaskEventInput {
    listId: string
    taskId: string
    actorId: string
    action: ShareTaskAction
}

export interface ShareNotificationTarget {
    listId: string
    listName: string
    count: number
}

export type ShareNotificationDispatcher = (
    userId: string,
    target: ShareNotificationTarget,
) => Promise<DispatchResult>

export interface ShareNotificationTickResult {
    sent: number
    failed: number
    skipped: number
    purged: number
}

function nowIso(): string {
    return new Date().toISOString()
}

export async function setShareNotifyEnabled(
    dataSource: DataSource,
    userId: string,
    enabled: boolean,
): Promise<void> {
    const now = nowIso()
    const value = enabled ? '1' : '0'
    const updated: Array<{ user_id: string }> = await dataSource.query(
        `UPDATE user_preferences SET value = ?, updated_at = ?
         WHERE user_id = ? AND key = ?
         RETURNING user_id`,
        [value, now, userId, PREFERENCE_KEY],
    )
    if (updated[0]) {
        return
    }
    try {
        await dataSource.query(
            'INSERT INTO user_preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)',
            [userId, PREFERENCE_KEY, value, now],
        )
    } catch {
        await dataSource.query(
            'UPDATE user_preferences SET value = ?, updated_at = ? WHERE user_id = ? AND key = ?',
            [value, now, userId, PREFERENCE_KEY],
        )
    }
}

export async function isShareNotifyEnabled(dataSource: DataSource, userId: string): Promise<boolean> {
    const rows: Array<{ value: string }> = await dataSource.query(
        'SELECT value FROM user_preferences WHERE user_id = ? AND key = ?',
        [userId, PREFERENCE_KEY],
    )
    // 没有任何记录时默认开启；显式关闭才返回 false。
    return rows[0] ? rows[0].value === '1' : true
}

/**
 * 记录一条共享任务事件；只写给开启了通知的其他成员，自身操作不通知。
 */
export async function recordShareTaskEvent(
    dataSource: DataSource,
    input: ShareTaskEventInput,
): Promise<number> {
    try {
        const recipients: Array<{ principal_id: string }> = await dataSource.query(
            `SELECT m.principal_id FROM list_members m
             WHERE m.list_id = ? AND m.principal_type = 'user' AND m.deleted_at IS NULL
               AND m.principal_id <> ?
               AND NOT EXISTS (
                   SELECT 1 FROM user_preferences p
                   WHERE p.user_id = m.principal_id AND p.key = ? AND p.value = '0'
               )`,
            [input.listId, input.actorId, PREFERENCE_KEY],
        )
        if (recipients.length === 0) {
            return 0
        }
        const now = nowIso()
        for (const recipient of recipients) {
            await dataSource.query(
                `INSERT INTO share_notification_events (id, recipient_id, list_id, task_id, actor_id, action, created_at, sent_at, attempts)
                 VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0)`,
                [uuidv7(), recipient.principal_id, input.listId, input.taskId, input.actorId, input.action, now],
            )
        }
        return recipients.length
    } catch (error) {
        console.warn('[share-notification] 记录失败', error instanceof Error ? error.message : error)
        return 0
    }
}

interface PendingEventRow {
    id: string
    recipient_id: string
    list_id: string
}

/**
 * 聚合发送：5 分钟窗口内同一列表的变更合并成一条通知；发送前按用户偏好与成员关系复查。
 */
export async function runShareNotificationTick(
    dataSource: DataSource,
    now = new Date(),
    options: { dispatcher?: ShareNotificationDispatcher } = {},
): Promise<ShareNotificationTickResult> {
    const isoNow = now.toISOString()
    const cutoff = new Date(now.getTime() - AGGREGATION_MS).toISOString()
    const dispatcher = options.dispatcher ?? ((userId, target) => sendSharePushToUser(dataSource, userId, target))

    // 已移除成员的历史待发事件直接作废，避免泄露列表名与活跃度。
    await dataSource.query(
        `UPDATE share_notification_events SET sent_at = ?
         WHERE sent_at IS NULL AND NOT EXISTS (
             SELECT 1 FROM list_members m
             WHERE m.list_id = share_notification_events.list_id
               AND m.principal_type = 'user' AND m.principal_id = share_notification_events.recipient_id
               AND m.deleted_at IS NULL
         )`,
        [isoNow],
    )

    const pending: PendingEventRow[] = await dataSource.query(
        `SELECT id, recipient_id, list_id FROM share_notification_events
         WHERE sent_at IS NULL AND created_at <= ?`,
        [cutoff],
    )
    const groups = new Map<string, { recipientId: string, listId: string, ids: string[] }>()
    for (const row of pending) {
        const key = `${row.recipient_id}:${row.list_id}`
        const group = groups.get(key) ?? { recipientId: row.recipient_id, listId: row.list_id, ids: [] }
        group.ids.push(row.id)
        groups.set(key, group)
    }

    let sent = 0
    let failed = 0
    let skipped = 0
    for (const group of groups.values()) {
        if (!await isShareNotifyEnabled(dataSource, group.recipientId)) {
            await markSent(dataSource, group.ids, isoNow)
            skipped += 1
            continue
        }
        const claimed: Array<{ id: string }> = await dataSource.query(
            `UPDATE share_notification_events SET sent_at = ?
             WHERE sent_at IS NULL AND id IN (${group.ids.map(() => '?').join(', ')})
             RETURNING id`,
            [isoNow, ...group.ids],
        )
        if (claimed.length === 0) {
            skipped += 1
            continue
        }
        const claimedIds = claimed.map((row) => row.id)
        const listRows: Array<{ name: string }> = await dataSource.query(
            'SELECT name FROM lists WHERE id = ? AND deleted_at IS NULL',
            [group.listId],
        )
        const listName = listRows[0]?.name
        if (!listName) {
            skipped += 1
            continue
        }

        let result: DispatchResult
        try {
            result = await dispatcher(group.recipientId, {
                listId: group.listId,
                listName,
                count: claimedIds.length,
            })
        } catch (error) {
            result = { ok: false, error: error instanceof Error ? error.message : '通知发送失败', retryable: true }
        }

        if (result.ok) {
            sent += 1
            continue
        }

        failed += 1
        await dataSource.query(
            `UPDATE share_notification_events SET attempts = attempts + 1
             WHERE id IN (${claimedIds.map(() => '?').join(', ')})`,
            claimedIds,
        )
        const attemptRows: Array<{ attempts: number }> = await dataSource.query(
            `SELECT attempts FROM share_notification_events WHERE id = ?`,
            [claimedIds[0]],
        )
        const attempts = Number(attemptRows[0]?.attempts ?? MAX_ATTEMPTS)
        if (result.retryable === false || attempts >= MAX_ATTEMPTS) {
            console.warn('[share-notification] 放弃发送', result.error ?? '未知错误')
            continue
        }
        // 释放 claim，下一 tick 继续重试。
        await dataSource.query(
            `UPDATE share_notification_events SET sent_at = NULL
             WHERE id IN (${claimedIds.map(() => '?').join(', ')})`,
            claimedIds,
        )
    }

    const purged: Array<{ id: string }> = await dataSource.query(
        `DELETE FROM share_notification_events
         WHERE sent_at IS NOT NULL AND sent_at < ?
         RETURNING id`,
        [new Date(now.getTime() - RETENTION_DAYS * 24 * 3_600_000).toISOString()],
    )
    return { sent, failed, skipped, purged: purged.length }
}

async function markSent(dataSource: DataSource, ids: string[], isoNow: string): Promise<void> {
    if (ids.length === 0) {
        return
    }
    await dataSource.query(
        `UPDATE share_notification_events SET sent_at = ? WHERE sent_at IS NULL AND id IN (${ids.map(() => '?').join(', ')})`,
        [isoNow, ...ids],
    )
}
