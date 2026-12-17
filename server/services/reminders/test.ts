import type { DataSource } from 'typeorm'
import { visibleListParams, visibleListSql } from '../lists/access'
import type { ReminderChannel, ReminderDeliveryDto } from '../../../shared/types/reminders'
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

export async function listReminderDeliveries(
    dataSource: DataSource,
    userId: string,
    limit = 20,
): Promise<ReminderDeliveryDto[]> {
    const fires = await dataSource.query(
        `SELECT f.id, t.title, f.channel, f.state, f.attempts, f.last_error,
                COALESCE(f.sent_at, f.fire_at) AS at
         FROM reminder_fires f
         JOIN tasks t ON t.id = f.task_id
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')}
         ORDER BY at DESC
         LIMIT ?`,
        [...visibleListParams(userId), limit],
    ) as Array<{
        id: string
        title: string
        channel: ReminderChannel
        state: string
        attempts: number
        last_error: string | null
        at: string
    }>
    const tests = await dataSource.query(
        `SELECT id, channel, state, attempts, last_error, created_at AS at
         FROM reminder_test_logs
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT ?`,
        [userId, limit],
    ) as Array<{
        id: string
        channel: ReminderChannel
        state: string
        attempts: number
        last_error: string | null
        at: string
    }>
    const deliveries: ReminderDeliveryDto[] = [
        ...fires.map((row) => ({
            id: row.id,
            source: 'task' as const,
            title: row.title,
            channel: row.channel,
            state: row.state,
            attempts: Number(row.attempts),
            lastError: row.last_error,
            at: row.at,
        })),
        ...tests.map((row) => ({
            id: row.id,
            source: 'test' as const,
            title: '测试提醒',
            channel: row.channel,
            state: row.state,
            attempts: Number(row.attempts),
            lastError: row.last_error,
            at: row.at,
        })),
    ]
    return deliveries
        .sort((left, right) => right.at.localeCompare(left.at))
        .slice(0, limit)
}
