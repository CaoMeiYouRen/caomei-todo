import type { TagDto } from './tags'

/**
 * 任务与步骤 API 的跨端类型。
 */

export type TaskStatus = 'todo' | 'doing' | 'blocked_on_agent' | 'awaiting_human' | 'done' | 'cancelled'

export interface TaskStepDto {
    id: string
    title: string
    done: boolean
    sortOrder: number
}

export interface TaskDto {
    id: string
    listId: string
    title: string
    notes: string | null
    status: TaskStatus
    importance: number
    dueAt: string | null
    dueTz: string | null
    scheduledStart: string | null
    scheduledEnd: string | null
    myDayOn: string | null
    rrule: string | null
    rruleDtstart: string | null
    tz: string | null
    nextOccurrenceAt: string | null
    sortOrder: number
    version: number
    createdAt: string
    updatedAt: string
    completedAt: string | null
    assigneeType: 'user' | 'agent' | null
    assigneeId: string | null
    steps: TaskStepDto[]
    tags: TagDto[]
}
