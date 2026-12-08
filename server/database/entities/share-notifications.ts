import { EntitySchema } from 'typeorm'

export interface UserPreference {
    userId: string
    key: string
    value: string
    updatedAt: string
}

export interface ShareNotificationEvent {
    id: string
    recipientId: string
    listId: string
    taskId: string
    actorId: string
    action: 'create' | 'complete' | 'delete'
    createdAt: string
    sentAt: string | null
    attempts: number
}

export const UserPreferenceSchema = new EntitySchema<UserPreference>({
    name: 'UserPreference',
    tableName: 'user_preferences',
    columns: {
        userId: { type: 'text', name: 'user_id', primary: true },
        key: { type: 'text', primary: true },
        value: { type: 'text' },
        updatedAt: { type: 'text', name: 'updated_at' },
    },
})

export const ShareNotificationEventSchema = new EntitySchema<ShareNotificationEvent>({
    name: 'ShareNotificationEvent',
    tableName: 'share_notification_events',
    columns: {
        id: { type: 'text', primary: true },
        recipientId: { type: 'text', name: 'recipient_id' },
        listId: { type: 'text', name: 'list_id' },
        taskId: { type: 'text', name: 'task_id' },
        actorId: { type: 'text', name: 'actor_id' },
        action: { type: 'text' },
        createdAt: { type: 'text', name: 'created_at' },
        sentAt: { type: 'text', name: 'sent_at', nullable: true },
        attempts: { type: 'integer', default: 0 },
    },
    indices: [
        { name: 'idx_share_notifications_pending', columns: ['sentAt', 'createdAt'] },
    ],
})
