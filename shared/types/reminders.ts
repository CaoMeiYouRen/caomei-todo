import type { NotificationChannelKind } from './channels'

export type ReminderAnchor = 'due' | 'scheduled_start' | 'absolute'
export type ReminderChannel = 'webpush' | NotificationChannelKind
export type ReminderFireState = 'pending' | 'sending' | 'sent' | 'failed' | 'acked' | 'skipped' | 'cancelled'

/**
 * 提醒规则与物化投递行的跨端类型。
 */

export interface ReminderDto {
    id: string
    taskId: string
    anchor: ReminderAnchor
    offsetSeconds: number | null
    absoluteAt: string | null
    channels: ReminderChannel[]
    escalateAfterSeconds: number
    enabled: boolean
    createdAt: string
    updatedAt: string
}

export interface ReminderDeliveryDto {
    id: string
    source: 'task' | 'test'
    title: string
    channel: ReminderChannel
    state: string
    attempts: number
    lastError: string | null
    at: string
}

export interface ReminderDeliveryPageDto {
    items: ReminderDeliveryDto[]
    page: number
    limit: number
    total: number
    hasMore: boolean
}

export interface ReminderFireDto {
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
