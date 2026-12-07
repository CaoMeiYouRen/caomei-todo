import { z } from 'zod'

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

export const createArtifactSchema = z.object({
    kind: z.enum(['url', 'file', 'summary', 'diff']),
    label: z.string().trim().min(1, '产出物名称不能为空').max(200, '产出物名称最多 200 个字符'),
    location: artifactLocationSchema,
    metadata: z.record(z.string(), z.unknown()).optional(),
})

export const failTaskSchema = z.object({
    error: z.string().trim().min(1, '失败原因不能为空').max(2000, '失败原因最多 2000 个字符'),
})

export type AssignTaskInput = z.infer<typeof assignTaskSchema>
export type RejectTaskInput = z.infer<typeof rejectTaskSchema>
export type StartRunInput = z.infer<typeof startRunSchema>
export type UpdateRunInput = z.infer<typeof updateRunSchema>
export type CreateArtifactInput = z.infer<typeof createArtifactSchema>
