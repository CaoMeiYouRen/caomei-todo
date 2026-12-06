import { z } from 'zod'

export const batchActionSchema = z.enum([
    'complete',
    'uncomplete',
    'delete',
    'move',
    'addTags',
    'removeTags',
])

export const batchTasksSchema = z.object({
    action: batchActionSchema,
    taskIds: z.array(z.string().trim().min(1))
        .min(1, '至少选择一个任务')
        .max(200, '一次最多操作 200 个任务'),
    listId: z.string().trim().min(1).optional(),
    tagIds: z.array(z.string().trim().min(1)).max(50).optional(),
}).superRefine((value, ctx) => {
    if (new Set(value.taskIds).size !== value.taskIds.length) {
        ctx.addIssue({ code: 'custom', path: ['taskIds'], message: '任务不能重复' })
    }
    if (value.action === 'move' && !value.listId) {
        ctx.addIssue({ code: 'custom', path: ['listId'], message: '移动任务需要目标列表' })
    }
    if ((value.action === 'addTags' || value.action === 'removeTags') && !value.tagIds?.length) {
        ctx.addIssue({ code: 'custom', path: ['tagIds'], message: '请选择标签' })
    }
})

export type BatchTasksInput = z.infer<typeof batchTasksSchema>
