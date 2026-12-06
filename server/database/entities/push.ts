import { EntitySchema } from 'typeorm'

export interface PushSubscription {
    id: string
    userId: string
    endpoint: string
    endpointHash: string
    p256dh: string
    auth: string
    ua: string | null
    createdAt: string
    lastSeenAt: string
    failedCount: number
    disabledAt: string | null
}

export const PushSubscriptionSchema = new EntitySchema<PushSubscription>({
    name: 'PushSubscription',
    tableName: 'push_subscriptions',
    columns: {
        id: { type: 'text', primary: true },
        userId: { type: 'text', name: 'user_id' },
        endpoint: { type: 'text' },
        endpointHash: { type: 'text', name: 'endpoint_hash' },
        p256dh: { type: 'text' },
        auth: { type: 'text' },
        ua: { type: 'text', nullable: true },
        createdAt: { type: 'text', name: 'created_at' },
        lastSeenAt: { type: 'text', name: 'last_seen_at' },
        failedCount: { type: 'integer', name: 'failed_count', default: 0 },
        disabledAt: { type: 'text', name: 'disabled_at', nullable: true },
    },
    indices: [
        { name: 'idx_push_user', columns: ['userId', 'disabledAt'] },
    ],
    uniques: [
        { name: 'uq_push_endpoint', columns: ['endpointHash'] },
    ],
})
