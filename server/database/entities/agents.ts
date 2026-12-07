import { EntitySchema } from 'typeorm'
import type { AgentScope } from '../../../shared/types/agents'

export type { AgentScope }

export interface Agent {
    id: string
    ownerId: string
    name: string
    tokenHash: string
    /** JSON 数组文本，避免依赖数据库 JSON 类型。 */
    scopes: string
    monthlyBudgetUsd: number | null
    enabled: boolean
    lastUsedAt: string | null
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export const AgentSchema = new EntitySchema<Agent>({
    name: 'Agent',
    tableName: 'agents',
    columns: {
        id: { type: 'text', primary: true },
        ownerId: { type: 'text', name: 'owner_id' },
        name: { type: 'text' },
        tokenHash: { type: 'text', name: 'token_hash' },
        scopes: { type: 'text' },
        monthlyBudgetUsd: { type: 'real', name: 'monthly_budget_usd', nullable: true },
        enabled: { type: 'boolean', default: true },
        lastUsedAt: { type: 'text', name: 'last_used_at', nullable: true },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    indices: [
        { name: 'idx_agents_owner', columns: ['ownerId', 'deletedAt'] },
    ],
    uniques: [
        { name: 'uq_agents_token_hash', columns: ['tokenHash'] },
    ],
})
