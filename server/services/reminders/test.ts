import type { DataSource } from 'typeorm'
import { visibleListParams, visibleListSql } from '../lists/access'
import type { ReminderChannel, ReminderDeliveryDto, ReminderDeliveryPageDto } from '../../../shared/types/reminders'
import { REMINDER_DELIVERY_DEFAULT_LIMIT, REMINDER_DELIVERY_MAX_LIMIT } from '../../../shared/validation/reminders'
import { sendTestExternal } from '../push/external'
import { sendTestWebPush } from '../push/webpush'
import { logEvent } from '../../utils/log'
import { uuidv7 } from '../../utils/id'

export interface TestReminderResult {
    ok: boolean
    channel: ReminderChannel
    error: string
}

export async function sendTestReminder(
    dataSource: DataSource,
    userId: string,
    channel: ReminderChannel,
): Promise<TestReminderResult> {
    const result = channel === 'webpush'
        ? await sendTestWebPush(dataSource, userId)
        : await sendTestExternal(dataSource, userId, channel)
    logEvent(result.ok ? 'info' : 'warn', 'reminders', '处理测试提醒', {
        channel,
        ok: result.ok,
        error: result.ok ? undefined : (result.error || '测试发送失败'),
    })
    const now = new Date().toISOString()
    await dataSource.query(
        `INSERT INTO reminder_test_logs (id, user_id, channel, state, attempts, last_error, created_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`,
        [
            uuidv7(),
            userId,
            channel,
            result.ok ? 'sent' : 'failed',
            result.ok ? null : (result.error ?? '测试发送失败'),
            now,
        ],
    )
    return {
        ok: result.ok,
        channel,
        error: result.error ?? '',
    }
}

/**
 * 提醒投递记录分页：真实任务 fire 与测试日志两个来源合并去重、按时间稳定排序后分页。
 *
 * 使用单条 UNION ALL 查询在数据库内完成合并、稳定排序与 LIMIT / OFFSET，
 * 避免深页时把 offset + limit 行拉入内存；去重键 source + id（两来源各自主键唯一）。
 */
export async function listReminderDeliveriesPage(
    dataSource: DataSource,
    userId: string,
    options: { page?: number, limit?: number } = {},
): Promise<ReminderDeliveryPageDto> {
    const page = Number.isInteger(options.page) && Number(options.page) > 0 ? Number(options.page) : 1
    const rawLimit = Number.isInteger(options.limit) && Number(options.limit) > 0
        ? Number(options.limit)
        : REMINDER_DELIVERY_DEFAULT_LIMIT
    const limit = Math.min(rawLimit, REMINDER_DELIVERY_MAX_LIMIT)
    const offset = (page - 1) * limit
    const listParams = visibleListParams(userId)
    const countRows = await dataSource.query(
        `SELECT (
             (SELECT COUNT(*)
              FROM reminder_fires f
              JOIN tasks t ON t.id = f.task_id
              JOIN lists l ON l.id = t.list_id
              WHERE ${visibleListSql('l')})
             +
             (SELECT COUNT(*) FROM reminder_test_logs WHERE user_id = ?)
         ) AS count`,
        [...listParams, userId],
    ) as Array<{ count: number }>
    const total = Number(countRows[0]?.count ?? 0)
    if (offset >= total) {
        return { items: [], page, limit, total, hasMore: false }
    }
    const rows = await dataSource.query(
        `SELECT id, source, title, channel, state, attempts, last_error, at
         FROM (
             SELECT f.id AS id, 'task' AS source, t.title AS title, f.channel AS channel,
                    f.state AS state, f.attempts AS attempts, f.last_error AS last_error,
                    COALESCE(f.sent_at, f.fire_at) AS at
             FROM reminder_fires f
             JOIN tasks t ON t.id = f.task_id
             JOIN lists l ON l.id = t.list_id
             WHERE ${visibleListSql('l')}
             UNION ALL
             SELECT id AS id, 'test' AS source, '测试提醒' AS title, channel AS channel,
                    state AS state, attempts AS attempts, last_error AS last_error,
                    created_at AS at
             FROM reminder_test_logs
             WHERE user_id = ?
         ) AS deliveries
         ORDER BY at DESC, source ASC, id DESC
         LIMIT ? OFFSET ?`,
        [...listParams, userId, limit, offset],
    ) as Array<{
        id: string
        source: 'task' | 'test'
        title: string
        channel: ReminderChannel
        state: string
        attempts: number
        last_error: string | null
        at: string
    }>
    const items: ReminderDeliveryDto[] = rows.map((row) => ({
        id: row.id,
        source: row.source,
        title: row.title,
        channel: row.channel,
        state: row.state,
        attempts: Number(row.attempts),
        lastError: row.last_error,
        at: row.at,
    }))
    return {
        items,
        page,
        limit,
        total,
        hasMore: offset + items.length < total,
    }
}

/**
 * 兼容旧调用：返回第一页投递记录。
 */
export async function listReminderDeliveries(
    dataSource: DataSource,
    userId: string,
    limit = REMINDER_DELIVERY_DEFAULT_LIMIT,
): Promise<ReminderDeliveryDto[]> {
    return (await listReminderDeliveriesPage(dataSource, userId, { page: 1, limit })).items
}
