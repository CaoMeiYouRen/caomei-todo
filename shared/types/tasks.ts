import type { TagDto } from './tags'

/**
 * 任务与步骤 API 的跨端类型。
 */

import type { ListRole } from './lists'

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
    /** 当前查看者在所属列表的角色；任务列表与详情接口填充，导出 / 同步会剔除。 */
    role?: ListRole
}
