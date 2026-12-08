import { z } from 'zod'

export const taskStatusSchema = z.enum([
    'todo',
    'doing',
    'blocked_on_agent',
    'awaiting_human',
    'done',
    'cancelled',
])

const titleSchema = z.string()
    .trim()
    .min(1, '任务标题不能为空')
    .max(500, '任务标题最多 500 个字符')

const notesSchema = z.string()
    .max(20_000, '备注最多 20000 个字符')
    .nullable()

const timestampSchema = z.string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), '时间需为 ISO 8601 格式')
    .nullable()

const dateSchema = z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, '日期需为 YYYY-MM-DD')
    .nullable()

const sortOrderSchema = z.number()
    .int('排序值必须为整数')
    .min(-1_000_000, '排序值过小')
    .max(1_000_000, '排序值过大')

const timeZoneSchema = z.string()
    .trim()
    .max(64, '时区最多 64 个字符')
    .nullable()

export const createTaskSchema = z.object({
    title: titleSchema,
    notes: notesSchema.optional(),
    importance: z.number().int().min(0).max(1).optional(),
    dueAt: timestampSchema.optional(),
    dueTz: timeZoneSchema.optional(),
    scheduledStart: timestampSchema.optional(),
    scheduledEnd: timestampSchema.optional(),
    myDayOn: dateSchema.optional(),
    rrule: z.string().trim().max(1000, '重复规则最多 1000 个字符').nullable().optional(),
    rruleDtstart: timestampSchema.optional(),
    tz: timeZoneSchema.optional(),
})

export const updateTaskSchema = z.object({
    title: titleSchema.optional(),
    notes: notesSchema.optional(),
    status: taskStatusSchema.optional(),
    importance: z.number().int().min(0).max(1).optional(),
    dueAt: timestampSchema.optional(),
    dueTz: timeZoneSchema.optional(),
    scheduledStart: timestampSchema.optional(),
    scheduledEnd: timestampSchema.optional(),
    myDayOn: dateSchema.optional(),
    sortOrder: sortOrderSchema.optional(),
    listId: z.string().trim().min(1).optional(),
    rrule: z.string().trim().max(1000, '重复规则最多 1000 个字符').nullable().optional(),
    rruleDtstart: timestampSchema.optional(),
    tz: timeZoneSchema.optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), '至少提供一个字段')

export const createStepSchema = z.object({
    title: z.string().trim().min(1, '步骤内容不能为空').max(500, '步骤最多 500 个字符'),
})

export const updateStepSchema = z.object({
    title: z.string().trim().min(1, '步骤内容不能为空').max(500, '步骤最多 500 个字符').optional(),
    done: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), '至少提供一个字段')

export const reorderTasksSchema = z.object({
    taskIds: z.array(z.string().trim().min(1)).max(1000, '一次最多排序 1000 个任务'),
})

export type CreateTaskInput = z.infer<typeof createTaskSchema>
export const setTaskAssigneeSchema = z.object({
    userId: z.string().trim().min(1, '成员 ID 不能为空').nullable(),
})

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>
export type CreateStepInput = z.infer<typeof createStepSchema>
export type UpdateStepInput = z.infer<typeof updateStepSchema>
