import { z } from 'zod'
import { AGENT_SCOPES } from '../types/agents'

const nameSchema = z.string()
    .trim()
    .min(1, '名称不能为空')
    .max(80, '名称最多 80 个字符')

const scopesSchema = z.array(z.enum(AGENT_SCOPES))
    .min(1, '至少授权一个 scope')
    .max(AGENT_SCOPES.length, 'scope 数量超出范围')
    .refine((items) => new Set(items).size === items.length, 'scope 不能重复')

const monthlyBudgetSchema = z.number()
    .min(0, '月度预算不能为负数')
    .max(1_000_000, '月度预算过大')
    .nullable()

export const createAgentSchema = z.object({
    name: nameSchema,
    scopes: scopesSchema,
    monthlyBudgetUsd: monthlyBudgetSchema.optional(),
})

export const updateAgentSchema = z.object({
    name: nameSchema.optional(),
    scopes: scopesSchema.optional(),
    monthlyBudgetUsd: monthlyBudgetSchema.optional(),
    enabled: z.boolean().optional(),
}).refine(
    (value) => value.name !== undefined
        || value.scopes !== undefined
        || value.monthlyBudgetUsd !== undefined
        || value.enabled !== undefined,
    '至少提供一个字段',
)

export type CreateAgentInput = z.infer<typeof createAgentSchema>
export type UpdateAgentInput = z.infer<typeof updateAgentSchema>
