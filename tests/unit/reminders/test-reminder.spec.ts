import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendNotification } from 'web-push'
import { createDataSource } from '../../../server/database'
import { createReminder } from '../../../server/services/reminders'
import { listReminderDeliveries, listReminderDeliveriesPage, sendTestReminder } from '../../../server/services/reminders/test'
import { reminderDeliveriesQuerySchema } from '../../../shared/validation/reminders'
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

    it('投递记录双来源分页：稳定排序、跨页不重不漏、空页与默认参数', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        const base = Date.parse('2026-12-30T00:00:00.000Z')
        for (let index = 0; index < 25; index += 1) {
            const at = new Date(base + index * 60_000).toISOString()
            await dataSource.query(
                `INSERT INTO reminder_fires (id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts, sent_at)
                 VALUES (?, ?, 'task-1', ?, 'webpush', ?, 'sent', 1, ?)`,
                [`fire-${String(index).padStart(2, '0')}`, reminder.id, at, at, at],
            )
        }
        for (let index = 0; index < 5; index += 1) {
            const at = new Date(base + index * 5 * 60_000 + 30_000).toISOString()
            await dataSource.query(
                `INSERT INTO reminder_test_logs (id, user_id, channel, state, attempts, last_error, created_at)
                 VALUES (?, 'user-1', 'webpush', 'failed', 1, NULL, ?)`,
                [`test-${index}`, at],
            )
        }

        const first = await listReminderDeliveriesPage(dataSource, 'user-1', { page: 1, limit: 20 })
        expect(first).toMatchObject({ page: 1, limit: 20, total: 31, hasMore: true })
        expect(first.items).toHaveLength(20)
        const second = await listReminderDeliveriesPage(dataSource, 'user-1', { page: 2, limit: 20 })
        expect(second).toMatchObject({ page: 2, limit: 20, total: 31, hasMore: false })
        expect(second.items).toHaveLength(11)
        const keys = [...first.items, ...second.items].map((item) => `${item.source}:${item.id}`)
        expect(new Set(keys).size).toBe(31)
        const all = [...first.items, ...second.items]
        for (let index = 1; index < all.length; index += 1) {
            expect(all[index - 1]!.at >= all[index]!.at).toBe(true)
        }
        expect(all.some((item) => item.source === 'task' && item.title === '任务标题')).toBe(true)
        expect(all.some((item) => item.source === 'test' && item.title === '测试提醒')).toBe(true)

        const emptyPage = await listReminderDeliveriesPage(dataSource, 'user-1', { page: 99, limit: 20 })
        expect(emptyPage).toEqual({ items: [], page: 99, limit: 20, total: 31, hasMore: false })
        const defaults = await listReminderDeliveriesPage(dataSource, 'user-1')
        expect(defaults).toMatchObject({ page: 1, limit: 20, total: 31, hasMore: true })
        const clamped = await listReminderDeliveriesPage(dataSource, 'user-1', { page: 1, limit: 999 })
        expect(clamped.limit).toBe(50)
    })

    it('投递记录分页只返回当前用户可见数据', async () => {
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
        const now = new Date().toISOString()
        await dataSource.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-2', 'user-2', '他人列表', now, now],
        )
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            ['task-2', 'list-2', '他人任务', now, now, now],
        )
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        const otherReminder = await createReminder(dataSource, 'user-2', 'task-2', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        await dataSource.query(
            `INSERT INTO reminder_fires (id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts, sent_at)
             VALUES ('own-fire', ?, 'task-1', '2026-12-30T01:00:00.000Z', 'webpush', '2026-12-30T01:00:00.000Z', 'sent', 1, '2026-12-30T01:00:00.000Z')`,
            [reminder.id],
        )
        await dataSource.query(
            `INSERT INTO reminder_fires (id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts, sent_at)
             VALUES ('other-fire', ?, 'task-2', '2026-12-30T02:00:00.000Z', 'webpush', '2026-12-30T02:00:00.000Z', 'sent', 1, '2026-12-30T02:00:00.000Z')`,
            [otherReminder.id],
        )
        await dataSource.query(
            `INSERT INTO reminder_test_logs (id, user_id, channel, state, attempts, last_error, created_at)
             VALUES ('own-test', 'user-1', 'webpush', 'failed', 1, NULL, '2026-12-30T03:00:00.000Z'),
                    ('other-test', 'user-2', 'webpush', 'failed', 1, NULL, '2026-12-30T04:00:00.000Z')`,
        )
        const page = await listReminderDeliveriesPage(dataSource, 'user-1', { page: 1, limit: 50 })
        const pageIds = page.items.map((item) => item.id)
        expect(pageIds).toContain('own-test')
        expect(pageIds).toContain('own-fire')
        expect(pageIds).not.toContain('other-fire')
        expect(pageIds).not.toContain('other-test')
        expect(page.total).toBe(page.items.length)
        const otherPage = await listReminderDeliveriesPage(dataSource, 'user-2', { page: 1, limit: 50 })
        const otherIds = otherPage.items.map((item) => item.id)
        expect(otherIds).toContain('other-test')
        expect(otherIds).toContain('other-fire')
        expect(otherIds).not.toContain('own-fire')
        expect(otherIds).not.toContain('own-test')
        expect(otherPage.total).toBe(otherPage.items.length)
    })

    it('投递记录分页查询参数校验：非法参数拒绝、默认值可用', () => {
        expect(reminderDeliveriesQuerySchema.safeParse({}).data).toEqual({ page: 1, limit: 20 })
        expect(reminderDeliveriesQuerySchema.safeParse({ page: '2', limit: '50' }).success).toBe(true)
        for (const input of [
            { page: '0' },
            { page: '-1' },
            { page: 'abc' },
            { page: '1.5' },
            { limit: '0' },
            { limit: '51' },
            { limit: 'x' },
        ]) {
            expect(reminderDeliveriesQuerySchema.safeParse(input).success).toBe(false)
        }
    })
})
