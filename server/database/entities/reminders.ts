import { EntitySchema } from 'typeorm'

export type ReminderAnchor = 'due' | 'scheduled_start' | 'absolute'
export type ReminderChannel = 'webpush' | 'feishu' | 'serverchan' | 'email' | 'ntfy'
export type ReminderFireState = 'pending' | 'sending' | 'sent' | 'failed' | 'acked' | 'skipped' | 'cancelled'

export interface Reminder {
    id: string
    taskId: string
    anchor: ReminderAnchor
    offsetSeconds: number | null
    absoluteAt: string | null
    channels: string
    escalateAfterSeconds: number
    enabled: boolean
    createdAt: string
    updatedAt: string
}

export interface ReminderFire {
    id: string
    reminderId: string
    taskId: string
    occurrenceAt: string
    channel: ReminderChannel
    fireAt: string
    state: ReminderFireState
    attempts: number
    claimedAt: string | null
    sentAt: string | null
    ackedAt: string | null
    lastError: string | null
    nextAttemptAt: string | null
}

export const ReminderSchema = new EntitySchema<Reminder>({
    name: 'Reminder',
    tableName: 'reminders',
    columns: {
        id: { type: 'text', primary: true },
        taskId: { type: 'text', name: 'task_id' },
        anchor: { type: 'text' },
        offsetSeconds: { type: 'integer', name: 'offset_seconds', nullable: true },
        absoluteAt: { type: 'text', name: 'absolute_at', nullable: true },
        channels: { type: 'text' },
        escalateAfterSeconds: { type: 'integer', name: 'escalate_after_seconds', default: 300 },
        enabled: { type: 'boolean', default: true },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
    },
    indices: [
        { name: 'idx_reminders_task', columns: ['taskId', 'enabled'] },
    ],
})

export const ReminderFireSchema = new EntitySchema<ReminderFire>({
    name: 'ReminderFire',
    tableName: 'reminder_fires',
    columns: {
        id: { type: 'text', primary: true },
        reminderId: { type: 'text', name: 'reminder_id' },
        taskId: { type: 'text', name: 'task_id' },
        occurrenceAt: { type: 'text', name: 'occurrence_at', default: '' },
        channel: { type: 'text' },
        fireAt: { type: 'text', name: 'fire_at' },
        state: { type: 'text', default: 'pending' },
        attempts: { type: 'integer', default: 0 },
        claimedAt: { type: 'text', name: 'claimed_at', nullable: true },
        sentAt: { type: 'text', name: 'sent_at', nullable: true },
        ackedAt: { type: 'text', name: 'acked_at', nullable: true },
        lastError: { type: 'text', name: 'last_error', nullable: true },
        nextAttemptAt: { type: 'text', name: 'next_attempt_at', nullable: true },
    },
    indices: [
        { name: 'idx_fires_due', columns: ['state', 'fireAt'] },
        { name: 'idx_fires_task', columns: ['taskId', 'occurrenceAt'] },
    ],
    uniques: [
        { name: 'uq_reminder_fires_slot', columns: ['reminderId', 'occurrenceAt', 'channel'] },
    ],
})
