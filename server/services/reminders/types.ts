import type { ReminderChannel, ReminderFireState } from '../../../shared/types/reminders'

export interface ReminderFireRow {
    id: string
    reminder_id: string
    task_id: string
    occurrence_at: string
    channel: ReminderChannel
    fire_at: string
    state: ReminderFireState
    attempts: number
    next_attempt_at: string | null
}

export interface DispatchResult {
    ok: boolean
    error?: string
    retryable?: boolean
}

export type FireDispatcher = (fire: ReminderFireRow) => Promise<DispatchResult>
