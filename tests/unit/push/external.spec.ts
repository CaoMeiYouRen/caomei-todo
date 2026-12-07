import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createChannel } from '../../../server/services/channels'
import { createReminder } from '../../../server/services/reminders'
import type { ReminderFireRow } from '../../../server/services/reminders/types'
import { createExternalDispatcher, sendTestExternal } from '../../../server/services/push/external'
import type { NotificationChannelKind } from '../../../shared/types/channels'
import { resetEnvCache } from '../../../shared/validation/env'

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }))

vi.mock('push-all-in-one', () => {
    const Channel = class { send = sendMock }
    return {
        CustomEmail: Channel,
        Dingtalk: Channel,
        Discord: Channel,
        Feishu: Channel,
        IGot: Channel,
        Ntfy: Channel,
        OneBot: Channel,
        PushDeer: Channel,
        PushPlus: Channel,
        Qmsg: Channel,
        ServerChanTurbo: Channel,
        ServerChanV3: Channel,
        Telegram: Channel,
        WPush: Channel,
        WechatApp: Channel,
        WechatRobot: Channel,
        WxPusher: Channel,
        XiZhi: Channel,
    }
})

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

    it('18 类通道均可通过注册表映射到 push-all-in-one', async () => {
        const samples: Array<{ kind: NotificationChannelKind, config: Record<string, string | number | boolean> }> = [
            { kind: 'feishu', config: { FEISHU_APP_ID: 'id', FEISHU_APP_SECRET: 'secret', receive_id_type: 'open_id', receive_id: 'ou' } },
            { kind: 'dingtalk', config: { DINGTALK_ACCESS_TOKEN: 'token' } },
            { kind: 'wechat-app', config: { WECHAT_APP_CORPID: 'corp', WECHAT_APP_SECRET: 'secret', WECHAT_APP_AGENTID: 1, touser: '@all' } },
            { kind: 'wechat-robot', config: { WECHAT_ROBOT_KEY: 'key' } },
            { kind: 'telegram', config: { TELEGRAM_BOT_TOKEN: 'token', TELEGRAM_CHAT_ID: 1 } },
            { kind: 'discord', config: { DISCORD_WEBHOOK: 'https://discord.example/webhook' } },
            { kind: 'serverchan', config: { SERVER_CHAN_V3_SENDKEY: 'sctp1tkey' } },
            { kind: 'serverchan-turbo', config: { SERVER_CHAN_TURBO_SENDKEY: 'SCTkey' } },
            { kind: 'ntfy', config: { NTFY_URL: 'https://ntfy.sh', NTFY_TOPIC: 'topic' } },
            { kind: 'email', config: { EMAIL_TO_ADDRESS: 'a@example.com', EMAIL_AUTH_USER: 'a@example.com', EMAIL_AUTH_PASS: 'pass', EMAIL_HOST: 'smtp.example.com', EMAIL_PORT: 465, EMAIL_SECURE: true } },
            { kind: 'qmsg', config: { QMSG_KEY: 'key', type: 'send', qq: '123' } },
            { kind: 'pushplus', config: { PUSH_PLUS_TOKEN: 'token' } },
            { kind: 'pushdeer', config: { PUSH_DEER_PUSH_KEY: 'key' } },
            { kind: 'xizhi', config: { XI_ZHI_KEY: 'key' } },
            { kind: 'igot', config: { I_GOT_KEY: 'key' } },
            { kind: 'wxpusher', config: { WX_PUSHER_APP_TOKEN: 'token', WX_PUSHER_UID: 'uid' } },
            { kind: 'onebot', config: { ONE_BOT_BASE_URL: 'https://onebot.example', message_type: 'private', user_id: 123 } },
            { kind: 'wpush', config: { WPUSH_APIKEY: 'key' } },
        ]
        sendMock.mockResolvedValue({ status: 200, statusText: 'OK', data: {} })
        for (const sample of samples) {
            await createChannel(dataSource, 'user-1', { kind: sample.kind, enabled: true, config: sample.config })
            sendMock.mockClear()
            const result = await sendTestExternal(dataSource, 'user-1', sample.kind)
            expect(result.ok, sample.kind).toBe(true)
            expect(sendMock, sample.kind).toHaveBeenCalledTimes(1)
        }
    })
})
