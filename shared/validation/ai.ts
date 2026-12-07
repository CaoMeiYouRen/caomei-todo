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

export type AssignTaskInput = z.infer<typeof assignTaskSchema>
export type RejectTaskInput = z.infer<typeof rejectTaskSchema>
