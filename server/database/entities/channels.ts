import { EntitySchema } from 'typeorm'
import type { NotificationChannelKind } from '../../../shared/types/channels'

export type { NotificationChannelKind }

export interface NotificationChannel {
    id: string
    userId: string
    kind: NotificationChannelKind
    configEncrypted: string
    enabled: boolean
    createdAt: string
    updatedAt: string
}

export const NotificationChannelSchema = new EntitySchema<NotificationChannel>({
    name: 'NotificationChannel',
    tableName: 'notification_channels',
    columns: {
        id: { type: 'text', primary: true },
        userId: { type: 'text', name: 'user_id' },
        kind: { type: 'text' },
        configEncrypted: { type: 'text', name: 'config_encrypted' },
        enabled: { type: 'boolean', default: true },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
    },
    indices: [
        { name: 'idx_channels_user', columns: ['userId', 'enabled'] },
    ],
})
