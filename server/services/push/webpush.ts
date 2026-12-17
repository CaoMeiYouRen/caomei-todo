import type { DataSource } from 'typeorm'
import { sendNotification, setVapidDetails } from 'web-push'
import { resolveReminderReceiver } from '../reminders'
import type { DispatchResult, FireDispatcher, ReminderFireRow } from '../reminders/types'
import { logEvent } from '../../utils/log'
import { getVapidConfig } from './subscriptions'

interface SubscriptionRow {
    id: string
    endpoint: string
    p256dh: string
    auth: string
}

async function sendPayloadToSubscriptions(
    dataSource: DataSource,
    userId: string,
    payload: string,
): Promise<DispatchResult> {
    const config = getVapidConfig()
    if (!config) {
        logEvent('warn', 'push', 'Web Push 未配置 VAPID')
        return { ok: false, error: '未配置 VAPID 密钥', retryable: false }
    }
    const rows = await dataSource.query(
        `SELECT id, endpoint, p256dh, auth
         FROM push_subscriptions
         WHERE user_id = ? AND disabled_at IS NULL`,
        [userId],
    ) as SubscriptionRow[]
    if (rows.length === 0) {
        logEvent('info', 'push', 'Web Push 无可用订阅')
        return { ok: false, error: '没有可用的推送订阅', retryable: false }
    }

    setVapidDetails(config.subject, config.publicKey, config.privateKey)
    let delivered = 0
    let lastError = ''
    let retryable = false
    for (const row of rows) {
        try {
            await sendNotification({
                endpoint: row.endpoint,
                keys: { p256dh: row.p256dh, auth: row.auth },
            }, payload)
            delivered += 1
        } catch (error) {
            const statusCode = (error as { statusCode?: number }).statusCode
            if (statusCode === 404 || statusCode === 410) {
                await dataSource.query('DELETE FROM push_subscriptions WHERE id = ?', [row.id])
                logEvent('debug', 'push', '移除失效推送订阅', { statusCode })
                continue
            }
            await dataSource.query(
                `UPDATE push_subscriptions
                 SET failed_count = failed_count + 1,
                     disabled_at = CASE WHEN failed_count + 1 >= 5 THEN ? ELSE disabled_at END
                 WHERE id = ?`,
                [new Date().toISOString(), row.id],
            )
            retryable = true
            lastError = error instanceof Error ? error.message : '推送失败'
        }
    }
    const failed = rows.length - delivered
    if (delivered > 0) {
        logEvent('info', 'push', 'Web Push 已提交', {
            subscriptions: rows.length,
            delivered,
            failed,
        })
        return { ok: true }
    }
    const message = lastError || '没有成功送达的订阅'
    logEvent('warn', 'push', 'Web Push 投递失败', {
        subscriptions: rows.length,
        delivered,
        failed,
        retryable,
        error: message.slice(0, 200),
    })
    return { ok: false, error: message, retryable }
}

/**
 * Web Push 投递：默认脱敏文案，点击打开对应任务。
 */
export function createWebPushDispatcher(dataSource: DataSource): FireDispatcher {
    return async (fire: ReminderFireRow): Promise<DispatchResult> => {
        if (fire.channel !== 'webpush') {
            return { ok: false, error: `通道 ${fire.channel} 尚未配置`, retryable: false }
        }
        let userId: string
        try {
            userId = (await resolveReminderReceiver(dataSource, fire.task_id)).userId
        } catch {
            return { ok: false, error: '任务不存在或无权提醒', retryable: false }
        }
        const payload = JSON.stringify({
            title: '1 条任务到期',
            body: '点击查看任务',
            tag: `task-${fire.task_id}-${fire.occurrence_at || fire.fire_at}`,
            data: {
                taskId: fire.task_id,
                fireId: fire.id,
                url: `/tasks/${fire.task_id}`,
            },
        })
        return sendPayloadToSubscriptions(dataSource, userId, payload)
    }
}

/**
 * 共享变更通知：只含列表名与条数，不含任务正文。
 */
export async function sendSharePushToUser(
    dataSource: DataSource,
    userId: string,
    input: { listId: string, listName: string, count: number },
): Promise<DispatchResult> {
    const payload = JSON.stringify({
        title: '共享列表有更新',
        body: `${input.listName} 有 ${input.count} 条更新`,
        tag: `share-${input.listId}`,
        data: { url: `/lists/${input.listId}` },
    })
    return sendPayloadToSubscriptions(dataSource, userId, payload)
}

export async function sendTestWebPush(dataSource: DataSource, userId: string): Promise<DispatchResult> {
    const payload = JSON.stringify({
        title: '测试提醒',
        body: '通知配置成功',
        tag: 'caomei-test-reminder',
        data: { url: '/settings' },
    })
    return sendPayloadToSubscriptions(dataSource, userId, payload)
}
