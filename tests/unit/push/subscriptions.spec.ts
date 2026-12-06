import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDataSource } from '../../../server/database'
import { resetEnvCache } from '../../../shared/validation/env'
import { cleanupStaleSubscriptions } from '../../../server/services/reminders/maintenance'
import {
    countPushSubscriptions,
    deletePushSubscription,
    getVapidConfig,
    hashPushEndpoint,
    savePushSubscription,
} from '../../../server/services/push/subscriptions'

let dataSource: DataSource

const subscription = {
    endpoint: 'https://push.example.test/subscription-1',
    keys: {
        p256dh: 'p256dh-key',
        auth: 'auth-key',
    },
    userAgent: 'test-agent',
}

beforeEach(async () => {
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

describe('Web Push 订阅', () => {
    it('注册订阅并计算 endpoint hash', async () => {
        const saved = await savePushSubscription(dataSource, 'user-1', subscription)
        expect(saved.endpointHash).toBe(hashPushEndpoint(subscription.endpoint))
        expect(await countPushSubscriptions(dataSource, 'user-1')).toBe(1)
    })

    it('同一 endpoint 重复订阅只更新一行', async () => {
        await savePushSubscription(dataSource, 'user-1', subscription)
        await savePushSubscription(dataSource, 'user-1', {
            ...subscription,
            keys: { p256dh: 'new-p256dh', auth: 'new-auth' },
        })
        expect(await countPushSubscriptions(dataSource, 'user-1')).toBe(1)
        const rows = await dataSource.query(
            'SELECT p256dh FROM push_subscriptions WHERE endpoint_hash = ?',
            [hashPushEndpoint(subscription.endpoint)],
        ) as Array<{ p256dh: string }>
        expect(rows[0]?.p256dh).toBe('new-p256dh')
    })

    it('同一浏览器切换账号后订阅归当前账号', async () => {
        await savePushSubscription(dataSource, 'user-1', subscription)
        await savePushSubscription(dataSource, 'user-2', subscription)
        expect(await countPushSubscriptions(dataSource, 'user-1')).toBe(0)
        expect(await countPushSubscriptions(dataSource, 'user-2')).toBe(1)
    })

    it('只能删除自己的订阅', async () => {
        await savePushSubscription(dataSource, 'user-1', subscription)
        expect(await deletePushSubscription(dataSource, 'user-2', subscription.endpoint)).toBe(false)
        expect(await countPushSubscriptions(dataSource, 'user-1')).toBe(1)
        expect(await deletePushSubscription(dataSource, 'user-1', subscription.endpoint)).toBe(true)
        expect(await countPushSubscriptions(dataSource, 'user-1')).toBe(0)
    })

    it('清理 30 天未续订的订阅，保留近期订阅', async () => {
        await savePushSubscription(dataSource, 'user-1', subscription)
        await savePushSubscription(dataSource, 'user-1', {
            ...subscription,
            endpoint: 'https://push.example.test/subscription-2',
        })
        await dataSource.query(
            'UPDATE push_subscriptions SET last_seen_at = ? WHERE endpoint = ?',
            [new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString(), subscription.endpoint],
        )
        await dataSource.query(
            'UPDATE push_subscriptions SET last_seen_at = ? WHERE endpoint = ?',
            [new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString(), 'https://push.example.test/subscription-2'],
        )
        const deleted = await cleanupStaleSubscriptions(dataSource, new Date())
        expect(deleted).toBe(1)
        expect(await countPushSubscriptions(dataSource, 'user-1')).toBe(1)
    })
})

describe('VAPID 配置', () => {
    beforeEach(() => {
        vi.stubEnv('SESSION_SECRET', 'x'.repeat(32))
        resetEnvCache()
    })

    it('缺少密钥时返回 null', () => {
        vi.stubEnv('VAPID_PUBLIC_KEY', '')
        vi.stubEnv('VAPID_PRIVATE_KEY', '')
        vi.stubEnv('VAPID_SUBJECT', '')
        resetEnvCache()
        expect(getVapidConfig()).toBeNull()
    })

    it('完整配置且 subject 合法时返回配置', () => {
        vi.stubEnv('VAPID_PUBLIC_KEY', 'public-key')
        vi.stubEnv('VAPID_PRIVATE_KEY', 'private-key')
        vi.stubEnv('VAPID_SUBJECT', 'mailto:admin@example.com')
        resetEnvCache()
        expect(getVapidConfig()).toEqual({
            publicKey: 'public-key',
            privateKey: 'private-key',
            subject: 'mailto:admin@example.com',
        })
    })

    it('subject 非法时返回 null', () => {
        vi.stubEnv('VAPID_PUBLIC_KEY', 'public-key')
        vi.stubEnv('VAPID_PRIVATE_KEY', 'private-key')
        vi.stubEnv('VAPID_SUBJECT', 'admin@example.com')
        resetEnvCache()
        expect(getVapidConfig()).toBeNull()
    })
})
