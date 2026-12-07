import { z } from 'zod'
import { createTaskSchema } from './tasks'

const acceptanceSchema = z.array(z.discriminatedUnion('type', [
    z.object({ type: z.literal('url'), value: z.string().url('验收链接需为合法 URL') }),
    z.object({ type: z.literal('assertion'), value: z.string().trim().min(1, '验收标准不能为空').max(500) }),
])).max(20, '验收标准最多 20 条')

export const assignTaskSchema = z.object({
    agentId: z.string().trim().min(1, '缺少 agent ID'),
    acceptance: acceptanceSchema.optional(),
})

export const rejectTaskSchema = z.object({
    reason: z.string().trim().min(1, '驳回原因不能为空').max(2000, '驳回原因最多 2000 个字符'),
})

export const startRunSchema = z.object({
    taskId: z.string().trim().min(1, '缺少任务 ID'),
    model: z.string().trim().max(100, '模型名最多 100 个字符').optional(),
})

export const updateRunSchema = z.object({
    model: z.string().trim().max(100, '模型名最多 100 个字符').optional(),
    tokensIn: z.number().int('输入 tokens 必须为整数').min(0).optional(),
    tokensOut: z.number().int('输出 tokens 必须为整数').min(0).optional(),
    status: z.enum(['succeeded', 'failed', 'cancelled']).optional(),
    lastError: z.string().trim().max(2000, '错误信息最多 2000 个字符').nullable().optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), '至少提供一个字段')

const artifactLocationSchema = z.string()
    .min(1, '产出物内容不能为空')
    .max(100_000, '产出物内容最多 100000 个字符')

export const artifactInputSchema = z.object({
    kind: z.enum(['url', 'file', 'summary', 'diff']),
    label: z.string().trim().min(1, '产出物名称不能为空').max(200, '产出物名称最多 200 个字符'),
    location: artifactLocationSchema,
    metadata: z.record(z.string(), z.unknown()).optional(),
})

export const createArtifactSchema = artifactInputSchema

export const agentTaskQuerySchema = z.object({
    status: z.enum(['todo', 'doing', 'blocked_on_agent', 'awaiting_human', 'done', 'cancelled']).optional(),
    listId: z.string().trim().min(1).optional(),
    dueBefore: z.string().trim().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})

export const agentSearchQuerySchema = z.object({
    query: z.string().trim().min(1, '搜索词不能为空').max(200),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})

export const agentAgendaQuerySchema = z.object({
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'today 需为 YYYY-MM-DD').optional(),
})

export const agentUsageQuerySchema = z.object({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month 需为 YYYY-MM').optional(),
})

export const agentCreateTaskSchema = createTaskSchema.extend({
    clientRequestId: z.string().trim().min(1, '缺少 clientRequestId').max(200),
    listId: z.string().trim().min(1).optional(),
})

export const agentUpdateTaskSchema = z.object({
    title: z.string().trim().min(1).max(500).optional(),
    notes: z.string().max(20_000).nullable().optional(),
    dueAt: z.string().trim().min(1).nullable().optional(),
    importance: z.number().int().min(0).max(1).optional(),
    artifacts: z.array(artifactInputSchema).max(20).optional(),
}).refine(
    (value) => value.title !== undefined
        || value.notes !== undefined
        || value.dueAt !== undefined
        || value.importance !== undefined
        || (value.artifacts && value.artifacts.length > 0),
    '至少提供一个字段',
)

export const failTaskSchema = z.object({
    error: z.string().trim().min(1, '失败原因不能为空').max(2000, '失败原因最多 2000 个字符'),
})

export type AssignTaskInput = z.infer<typeof assignTaskSchema>
export type RejectTaskInput = z.infer<typeof rejectTaskSchema>
export type StartRunInput = z.infer<typeof startRunSchema>
export type UpdateRunInput = z.infer<typeof updateRunSchema>
export type CreateArtifactInput = z.infer<typeof createArtifactSchema>
