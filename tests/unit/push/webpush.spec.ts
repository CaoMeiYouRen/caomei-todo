import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendNotification } from 'web-push'
import { createDataSource } from '../../../server/database'
import { createReminder } from '../../../server/services/reminders'
import type { ReminderFireRow } from '../../../server/services/reminders/types'
import { createWebPushDispatcher } from '../../../server/services/push/webpush'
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
        ['task-1', 'list-1', '机密任务标题', new Date(Date.now() + 60 * 60 * 1000).toISOString(), now, now],
    )
}

async function makeFire(): Promise<ReminderFireRow> {
    const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
        anchor: 'due',
        offsetSeconds: -900,
        channels: ['webpush'],
        escalateAfterSeconds: 300,
    })
    const rows = await dataSource.query(
        `SELECT id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts, next_attempt_at
         FROM reminder_fires WHERE reminder_id = ?`,
        [reminder.id],
    ) as ReminderFireRow[]
    return rows[0] as ReminderFireRow
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seed()
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(32))
    vi.stubEnv('VAPID_PUBLIC_KEY', 'public-key')
    vi.stubEnv('VAPID_PRIVATE_KEY', 'private-key')
    vi.stubEnv('VAPID_SUBJECT', 'mailto:admin@example.com')
    resetEnvCache()
    vi.mocked(sendNotification).mockReset()
})

afterEach(async () => {
    await dataSource.destroy()
    vi.unstubAllEnvs()
    resetEnvCache()
})

describe('Web Push 投递', () => {
    it('向当前用户的所有订阅发送脱敏通知', async () => {
        await savePushSubscription(dataSource, 'user-1', {
            endpoint: 'https://push.example.test/one',
            keys: { p256dh: 'p256dh', auth: 'auth' },
        })
        vi.mocked(sendNotification).mockResolvedValue({} as never)
        const fire = await makeFire()
        const result = await createWebPushDispatcher(dataSource)(fire)
        expect(result.ok).toBe(true)
        const [subscription, payload] = vi.mocked(sendNotification).mock.calls[0] ?? []
        expect(subscription?.endpoint).toBe('https://push.example.test/one')
        const parsed = JSON.parse(String(payload)) as { title: string, data: { taskId: string, fireId: string } }
        expect(parsed.title).not.toContain('机密任务标题')
        expect(parsed.data.taskId).toBe('task-1')
        expect(parsed.data.fireId).toBe(fire.id)
    })

    it('404 时删除失效订阅', async () => {
        await savePushSubscription(dataSource, 'user-1', {
            endpoint: 'https://push.example.test/gone',
            keys: { p256dh: 'p256dh', auth: 'auth' },
        })
        vi.mocked(sendNotification).mockRejectedValue(Object.assign(new Error('gone'), { statusCode: 404 }))
        const fire = await makeFire()
        const result = await createWebPushDispatcher(dataSource)(fire)
        expect(result.ok).toBe(false)
        const rows = await dataSource.query('SELECT id FROM push_subscriptions')
        expect(rows).toHaveLength(0)
    })

    it('其他错误累加 failed_count', async () => {
        await savePushSubscription(dataSource, 'user-1', {
            endpoint: 'https://push.example.test/error',
            keys: { p256dh: 'p256dh', auth: 'auth' },
        })
        vi.mocked(sendNotification).mockRejectedValue(new Error('upstream error'))
        const fire = await makeFire()
        const result = await createWebPushDispatcher(dataSource)(fire)
        expect(result).toMatchObject({ ok: false, retryable: true })
        const rows = await dataSource.query(
            'SELECT failed_count FROM push_subscriptions',
        ) as Array<{ failed_count: number }>
        expect(rows[0]?.failed_count).toBe(1)
    })

    it('同一设备连续失败 5 次后禁用', async () => {
        await savePushSubscription(dataSource, 'user-1', {
            endpoint: 'https://push.example.test/failing',
            keys: { p256dh: 'p256dh', auth: 'auth' },
        })
        vi.mocked(sendNotification).mockRejectedValue(new Error('upstream error'))
        const dispatcher = createWebPushDispatcher(dataSource)
        const fire = await makeFire()
        for (let attempt = 0; attempt < 5; attempt += 1) {
            await dispatcher(fire)
        }
        const rows = await dataSource.query(
            'SELECT failed_count, disabled_at FROM push_subscriptions',
        ) as Array<{ failed_count: number, disabled_at: string | null }>
        expect(rows[0]?.failed_count).toBe(5)
        expect(rows[0]?.disabled_at).not.toBeNull()
    })

    it('404 只删除失效设备，不影响其他订阅', async () => {
        await savePushSubscription(dataSource, 'user-1', {
            endpoint: 'https://push.example.test/gone',
            keys: { p256dh: 'p256dh', auth: 'auth' },
        })
        await savePushSubscription(dataSource, 'user-1', {
            endpoint: 'https://push.example.test/alive',
            keys: { p256dh: 'p256dh', auth: 'auth' },
        })
        vi.mocked(sendNotification).mockImplementation(async (subscription) => {
            if (subscription.endpoint.includes('gone')) {
                throw Object.assign(new Error('gone'), { statusCode: 404 })
            }
            return {} as never
        })
        const fire = await makeFire()
        const result = await createWebPushDispatcher(dataSource)(fire)
        expect(result.ok).toBe(true)
        const rows = await dataSource.query(
            'SELECT endpoint FROM push_subscriptions',
        ) as Array<{ endpoint: string }>
        expect(rows.map((row) => row.endpoint)).toEqual(['https://push.example.test/alive'])
    })

    it('没有订阅时不重试', async () => {
        const fire = await makeFire()
        const result = await createWebPushDispatcher(dataSource)(fire)
        expect(result).toMatchObject({ ok: false, retryable: false })
    })
})
