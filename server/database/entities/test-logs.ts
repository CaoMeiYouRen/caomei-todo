import { EntitySchema } from 'typeorm'

export type ReminderTestState = 'sent' | 'failed'

export interface ReminderTestLog {
    id: string
    userId: string
    channel: string
    state: ReminderTestState
    attempts: number
    lastError: string | null
    createdAt: string
}

export const ReminderTestLogSchema = new EntitySchema<ReminderTestLog>({
    name: 'ReminderTestLog',
    tableName: 'reminder_test_logs',
    columns: {
        id: { type: 'text', primary: true },
        userId: { type: 'text', name: 'user_id' },
        channel: { type: 'text' },
        state: { type: 'text', default: 'failed' },
        attempts: { type: 'integer', default: 1 },
        lastError: { type: 'text', name: 'last_error', nullable: true },
        createdAt: { type: 'text', name: 'created_at' },
    },
    indices: [
        { name: 'idx_test_logs_user', columns: ['userId', 'createdAt'] },
    ],
})
