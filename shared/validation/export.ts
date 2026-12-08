import { z } from 'zod'

const nullableString = z.string().nullable()

export const exportListSchema = z.object({
    id: z.string(),
    name: z.string(),
    color: nullableString,
    icon: nullableString,
    groupId: nullableString,
    sortOrder: z.number(),
    sortMode: z.string(),
    version: z.number(),
    totalTasks: z.number().optional(),
    incompleteTasks: z.number().optional(),
})

export const exportGroupSchema = z.object({
    id: z.string(),
    name: z.string(),
    sortOrder: z.number(),
})

export const exportTagSchema = z.object({
    id: z.string(),
    name: z.string(),
    color: nullableString,
    taskCount: z.number().optional(),
})

export const exportStepSchema = z.object({
    id: z.string(),
    title: z.string(),
    done: z.boolean(),
    sortOrder: z.number(),
})

export const exportTaskSchema = z.object({
    id: z.string(),
    listId: z.string(),
    title: z.string(),
    notes: nullableString,
    status: z.enum(['todo', 'doing', 'blocked_on_agent', 'awaiting_human', 'done', 'cancelled']),
    importance: z.number(),
    dueAt: nullableString,
    dueTz: nullableString,
    scheduledStart: nullableString,
    scheduledEnd: nullableString,
    myDayOn: nullableString,
    rrule: nullableString,
    rruleDtstart: nullableString,
    tz: nullableString,
    nextOccurrenceAt: nullableString,
    sortOrder: z.number(),
    version: z.number(),
    createdAt: z.string(),
    updatedAt: z.string(),
    completedAt: nullableString,
    assigneeType: z.enum(['user', 'agent']).nullable().optional(),
    assigneeId: nullableString.optional(),
    steps: z.array(exportStepSchema),
    tags: z.array(exportTagSchema),
})

export const exportPackageSchema = z.object({
    version: z.literal(1),
    app: z.string(),
    exportedAt: z.string(),
    lists: z.array(exportListSchema),
    groups: z.array(exportGroupSchema),
    tasks: z.array(exportTaskSchema),
    tags: z.array(exportTagSchema),
})

export type ExportPackage = z.infer<typeof exportPackageSchema>

export const importRequestSchema = z.object({
    package: exportPackageSchema,
    replace: z.boolean().optional(),
})
