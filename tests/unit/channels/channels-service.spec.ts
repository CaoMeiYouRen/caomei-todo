import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDataSource } from '../../../server/database'
import { resetEnvCache } from '../../../shared/validation/env'
import {
    createChannel,
    deleteChannel,
    listChannels,
    listEnabledChannels,
    updateChannel,
} from '../../../server/services/channels'

let dataSource: DataSource

const feishuInput = {
    kind: 'feishu' as const,
    enabled: true,
    config: {
        FEISHU_APP_ID: 'cli_app_id',
        FEISHU_APP_SECRET: 'secret-value',
        receive_id: 'ou_user',
        receive_id_type: 'open_id',
    },
}

beforeEach(async () => {
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(32))
    vi.stubEnv('ENCRYPTION_KEY', 'encryption-key-0123456789')
    resetEnvCache()
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
})

afterEach(async () => {
    await dataSource.destroy()
    vi.unstubAllEnvs()
    resetEnvCache()
})

describe('推送通道服务', () => {
    it('创建通道并以密文存储配置', async () => {
        const channel = await createChannel(dataSource, 'user-1', feishuInput)
        expect(channel.kind).toBe('feishu')
        expect(await listChannels(dataSource, 'user-1')).toHaveLength(1)
        const rows = await dataSource.query(
            'SELECT config_encrypted FROM notification_channels WHERE id = ?',
            [channel.id],
        ) as Array<{ config_encrypted: string }>
        expect(rows[0]?.config_encrypted).not.toContain('secret-value')
        expect(rows[0]?.config_encrypted.startsWith('v1:')).toBe(true)
    })

    it('启用通道可解密给投递器使用', async () => {
        const channel = await createChannel(dataSource, 'user-1', feishuInput)
        const enabled = await listEnabledChannels(dataSource, 'user-1', 'feishu')
        expect(enabled).toEqual([{
            id: channel.id,
            kind: 'feishu',
            config: feishuInput.config,
        }])
    })

    it('更新通道类型与配置', async () => {
        const channel = await createChannel(dataSource, 'user-1', feishuInput)
        const updated = await updateChannel(dataSource, 'user-1', channel.id, {
            kind: 'ntfy',
            enabled: true,
            config: { NTFY_URL: 'https://ntfy.example.test', NTFY_TOPIC: 'caomei' },
        })
        expect(updated.kind).toBe('ntfy')
        const enabled = await listEnabledChannels(dataSource, 'user-1', 'ntfy')
        expect(enabled[0]?.config).toEqual({ NTFY_URL: 'https://ntfy.example.test', NTFY_TOPIC: 'caomei' })
    })

    it('跨用户不可更新或删除通道', async () => {
        const channel = await createChannel(dataSource, 'user-1', feishuInput)
        await expect(updateChannel(dataSource, 'user-2', channel.id, feishuInput))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(deleteChannel(dataSource, 'user-2', channel.id))
            .rejects.toMatchObject({ statusCode: 404 })
    })

    it('删除通道后不再返回', async () => {
        const channel = await createChannel(dataSource, 'user-1', feishuInput)
        await deleteChannel(dataSource, 'user-1', channel.id)
        expect(await listChannels(dataSource, 'user-1')).toEqual([])
        expect(await listEnabledChannels(dataSource, 'user-1', 'feishu')).toEqual([])
    })

    it('支持 push-all-in-one 新通道，并按注册表校验必填项', async () => {
        const telegram = await createChannel(dataSource, 'user-1', {
            kind: 'telegram',
            enabled: true,
            config: {
                TELEGRAM_BOT_TOKEN: 'bot-token',
                TELEGRAM_CHAT_ID: 123456,
            },
        })
        expect(telegram.kind).toBe('telegram')
        const enabled = await listEnabledChannels(dataSource, 'user-1', 'telegram')
        expect(enabled[0]?.config).toEqual({
            TELEGRAM_BOT_TOKEN: 'bot-token',
            TELEGRAM_CHAT_ID: 123456,
        })

        await expect(createChannel(dataSource, 'user-1', {
            kind: 'telegram',
            config: { TELEGRAM_BOT_TOKEN: 'bot-token' },
        })).rejects.toMatchObject({ statusCode: 400 })
    })
})
