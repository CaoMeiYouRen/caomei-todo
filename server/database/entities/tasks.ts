import { EntitySchema } from 'typeorm'

export type TaskStatus = 'todo' | 'doing' | 'blocked_on_agent' | 'awaiting_human' | 'done' | 'cancelled'
export type TaskAssigneeType = 'user' | 'agent'

export interface Task {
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
    tz: string | null
    rrule: string | null
    rruleDtstart: string | null
    nextOccurrenceAt: string | null
    myDayOn: string | null
    assigneeType: TaskAssigneeType | null
    assigneeId: string | null
    sortOrder: number
    version: number
    createdAt: string
    updatedAt: string
    completedAt: string | null
    sourceUid: string | null
    deletedAt: string | null
}

export interface TaskStep {
    id: string
    taskId: string
    title: string
    done: boolean
    sortOrder: number
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface TaskOccurrence {
    id: string
    taskId: string
    occurrenceAt: string
    state: 'done' | 'skipped'
    resolvedAt: string
    createdAt: string
}

export const TaskSchema = new EntitySchema<Task>({
    name: 'Task',
    tableName: 'tasks',
    columns: {
        id: { type: 'text', primary: true },
        listId: { type: 'text', name: 'list_id' },
        title: { type: 'text' },
        notes: { type: 'text', nullable: true },
        status: { type: 'text', default: 'todo' },
        importance: { type: 'integer', default: 0 },
        dueAt: { type: 'text', name: 'due_at', nullable: true },
        dueTz: { type: 'text', name: 'due_tz', nullable: true },
        scheduledStart: { type: 'text', name: 'scheduled_start', nullable: true },
        scheduledEnd: { type: 'text', name: 'scheduled_end', nullable: true },
        tz: { type: 'text', nullable: true },
        rrule: { type: 'text', nullable: true },
        rruleDtstart: { type: 'text', name: 'rrule_dtstart', nullable: true },
        nextOccurrenceAt: { type: 'text', name: 'next_occurrence_at', nullable: true },
        myDayOn: { type: 'text', name: 'my_day_on', nullable: true },
        assigneeType: { type: 'text', name: 'assignee_type', nullable: true },
        assigneeId: { type: 'text', name: 'assignee_id', nullable: true },
        sortOrder: { type: 'integer', name: 'sort_order', default: 0 },
        version: { type: 'integer', default: 0 },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
        completedAt: { type: 'text', name: 'completed_at', nullable: true },
        sourceUid: { type: 'text', name: 'source_uid', nullable: true },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    indices: [
        { name: 'idx_tasks_list', columns: ['listId', 'deletedAt', 'sortOrder'] },
        { name: 'idx_tasks_status', columns: ['status', 'deletedAt'] },
        { name: 'idx_tasks_due', columns: ['dueAt'] },
        { name: 'idx_tasks_my_day', columns: ['myDayOn'] },
    ],
})

export const TaskStepSchema = new EntitySchema<TaskStep>({
    name: 'TaskStep',
    tableName: 'task_steps',
    columns: {
        id: { type: 'text', primary: true },
        taskId: { type: 'text', name: 'task_id' },
        title: { type: 'text' },
        done: { type: 'boolean', default: false },
        sortOrder: { type: 'integer', name: 'sort_order', default: 0 },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    indices: [
        { name: 'idx_task_steps_task', columns: ['taskId', 'sortOrder'] },
    ],
})

export const TaskOccurrenceSchema = new EntitySchema<TaskOccurrence>({
    name: 'TaskOccurrence',
    tableName: 'task_occurrences',
    columns: {
        id: { type: 'text', primary: true },
        taskId: { type: 'text', name: 'task_id' },
        occurrenceAt: { type: 'text', name: 'occurrence_at' },
        state: { type: 'text', default: 'done' },
        resolvedAt: { type: 'text', name: 'resolved_at' },
        createdAt: { type: 'text', name: 'created_at' },
    },
    uniques: [
        { name: 'uq_task_occurrences_task_time', columns: ['taskId', 'occurrenceAt'] },
    ],
})
