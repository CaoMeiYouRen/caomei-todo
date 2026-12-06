import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendNotification } from 'web-push'
import { createDataSource } from '../../../server/database'
import { createReminder } from '../../../server/services/reminders'
import { listReminderDeliveries, sendTestReminder } from '../../../server/services/reminders/test'
import { savePushSubscription } from '../../../server/services/push/subscriptions'
import { resetEnvCache } from '../../../shared/validation/env'

vi.mock('web-push', () => ({
    sendNotification: vi.fn(),
    setVapidDetails: vi.fn(),
}))

let dataSource: DataSource

async function seed(): Promise<void> {
    const now = new Date().toISOString()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['list-1', 'user-1', '任务', now, now],
    )
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ['task-1', 'list-1', '任务标题', new Date(Date.now() + 60 * 60 * 1000).toISOString(), now, now],
    )
}

beforeEach(async () => {
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(32))
    vi.stubEnv('VAPID_PUBLIC_KEY', 'public-key')
    vi.stubEnv('VAPID_PRIVATE_KEY', 'private-key')
    vi.stubEnv('VAPID_SUBJECT', 'mailto:admin@example.com')
    resetEnvCache()
    vi.mocked(sendNotification).mockReset()
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seed()
})

afterEach(async () => {
    await dataSource.destroy()
    vi.unstubAllEnvs()
    resetEnvCache()
})

describe('测试提醒与投递记录', () => {
    it('发送测试提醒并写入成功记录', async () => {
        await savePushSubscription(dataSource, 'user-1', {
            endpoint: 'https://push.example.test/one',
            keys: { p256dh: 'p256dh', auth: 'auth' },
        })
        vi.mocked(sendNotification).mockResolvedValue({} as never)
        const result = await sendTestReminder(dataSource, 'user-1', 'webpush')
        expect(result.ok).toBe(true)
        const logs = await dataSource.query(
            'SELECT channel, state, attempts FROM reminder_test_logs',
        ) as Array<{ channel: string, state: string, attempts: number }>
        expect(logs).toEqual([{ channel: 'webpush', state: 'sent', attempts: 1 }])
    })

    it('没有订阅时写入失败记录', async () => {
        const result = await sendTestReminder(dataSource, 'user-1', 'webpush')
        expect(result).toMatchObject({ ok: false, channel: 'webpush' })
        const logs = await dataSource.query(
            'SELECT state, last_error FROM reminder_test_logs',
        ) as Array<{ state: string, last_error: string | null }>
        expect(logs[0]?.state).toBe('failed')
        expect(logs[0]?.last_error).toContain('订阅')
    })

    it('投递记录合并任务 fire 与测试日志', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        expect(reminder.id).toBeTruthy()
        await sendTestReminder(dataSource, 'user-1', 'webpush')
        const deliveries = await listReminderDeliveries(dataSource, 'user-1')
        expect(deliveries.some((item) => item.source === 'task' && item.title === '任务标题')).toBe(true)
        expect(deliveries.some((item) => item.source === 'test' && item.title === '测试提醒')).toBe(true)
    })
})
