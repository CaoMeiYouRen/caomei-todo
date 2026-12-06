import { createHash } from 'node:crypto'
import type { DataSource } from 'typeorm'
import { getEnv } from '../../../shared/validation/env'
import type { PushSubscriptionInput } from '../../../shared/validation/push'
import { uuidv7 } from '../../utils/id'

export interface VapidConfig {
    publicKey: string
    privateKey: string
    subject: string
}

export interface SavedPushSubscription {
    id: string
    endpointHash: string
}

export function getVapidConfig(): VapidConfig | null {
    const env = getEnv()
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
        return null
    }
    if (!/^(mailto:|https:)/.test(env.VAPID_SUBJECT)) {
        return null
    }
    return {
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
        subject: env.VAPID_SUBJECT,
    }
}

export function hashPushEndpoint(endpoint: string): string {
    return createHash('sha256').update(endpoint).digest('hex')
}

/**
 * 同一 endpoint_hash 只保留一行；重复订阅更新 last_seen 并重新启用。
 */
export async function savePushSubscription(
    dataSource: DataSource,
    userId: string,
    input: PushSubscriptionInput,
): Promise<SavedPushSubscription> {
    const endpointHash = hashPushEndpoint(input.endpoint)
    const now = new Date().toISOString()
    return dataSource.transaction(async (manager) => {
        const rows = await manager.query(
            'SELECT id FROM push_subscriptions WHERE endpoint_hash = ?',
            [endpointHash],
        ) as Array<{ id: string }>
        const existing = rows[0]
        if (existing) {
            await manager.query(
                `UPDATE push_subscriptions
                 SET user_id = ?, endpoint = ?, p256dh = ?, auth = ?, ua = ?,
                     last_seen_at = ?, failed_count = 0, disabled_at = NULL
                 WHERE id = ?`,
                [userId, input.endpoint, input.keys.p256dh, input.keys.auth, input.userAgent ?? null, now, existing.id],
            )
            return { id: existing.id, endpointHash }
        }
        const id = uuidv7()
        await manager.query(
            `INSERT INTO push_subscriptions
                (id, user_id, endpoint, endpoint_hash, p256dh, auth, ua, created_at, last_seen_at, failed_count, disabled_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)`,
            [id, userId, input.endpoint, endpointHash, input.keys.p256dh, input.keys.auth, input.userAgent ?? null, now, now],
        )
        return { id, endpointHash }
    })
}

export async function deletePushSubscription(
    dataSource: DataSource,
    userId: string,
    endpoint: string,
): Promise<boolean> {
    const endpointHash = hashPushEndpoint(endpoint)
    const rows = await dataSource.query(
        'SELECT id FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?',
        [userId, endpointHash],
    ) as Array<{ id: string }>
    if (!rows[0]) {
        return false
    }
    await dataSource.query(
        'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?',
        [userId, endpointHash],
    )
    return true
}

export async function countPushSubscriptions(dataSource: DataSource, userId: string): Promise<number> {
    const rows = await dataSource.query(
        'SELECT COUNT(*) AS count FROM push_subscriptions WHERE user_id = ? AND disabled_at IS NULL',
        [userId],
    ) as Array<{ count: number }>
    return Number(rows[0]?.count ?? 0)
}
