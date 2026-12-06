import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createChannel } from '../../../server/services/channels'
import { createReminder } from '../../../server/services/reminders'
import type { ReminderFireRow } from '../../../server/services/reminders/types'
import { createExternalDispatcher } from '../../../server/services/push/external'
import { resetEnvCache } from '../../../shared/validation/env'

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }))

vi.mock('push-all-in-one', () => ({
    Feishu: class { send = sendMock },
    ServerChanV3: class { send = sendMock },
    CustomEmail: class { send = sendMock },
    Ntfy: class { send = sendMock },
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

async function createFeishuChannel(enabled = true): Promise<void> {
    await createChannel(dataSource, 'user-1', {
        kind: 'feishu',
        enabled,
        config: {
            FEISHU_APP_ID: 'app-id',
            FEISHU_APP_SECRET: 'app-secret',
            receive_id: 'ou_user',
            receive_id_type: 'open_id',
        },
    })
}

async function makeFire(channel: 'feishu' = 'feishu'): Promise<ReminderFireRow> {
    const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
        anchor: 'due',
        offsetSeconds: -900,
        channels: [channel],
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
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(32))
    vi.stubEnv('ENCRYPTION_KEY', 'encryption-key-0123456789')
    resetEnvCache()
    sendMock.mockReset()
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

describe('外部通道投递', () => {
    it('按任务接收者查找启用通道并发送', async () => {
        await createFeishuChannel()
        sendMock.mockResolvedValue({ status: 200, statusText: 'OK', data: {} })
        const fire = await makeFire()
        const result = await createExternalDispatcher(dataSource)(fire)
        expect(result.ok).toBe(true)
        expect(sendMock).toHaveBeenCalledWith('任务提醒', '点击查看任务', {
            receive_id_type: 'open_id',
            receive_id: 'ou_user',
            msg_type: 'text',
        })
    })

    it('4xx 不可重试，5xx 可重试', async () => {
        await createFeishuChannel()
        const fire = await makeFire()
        sendMock.mockResolvedValueOnce({ status: 400, statusText: 'Bad Request', data: {} })
        expect(await createExternalDispatcher(dataSource)(fire)).toMatchObject({ ok: false, retryable: false })
        sendMock.mockResolvedValueOnce({ status: 503, statusText: 'Unavailable', data: {} })
        expect(await createExternalDispatcher(dataSource)(fire)).toMatchObject({ ok: false, retryable: true })
    })

    it('没有启用通道时不重试', async () => {
        await createFeishuChannel(false)
        const fire = await makeFire()
        const result = await createExternalDispatcher(dataSource)(fire)
        expect(result).toMatchObject({ ok: false, retryable: false })
        expect(sendMock).not.toHaveBeenCalled()
    })
})
