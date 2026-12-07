/**
 * Agent 可授权的操作范围；MCP 工具按 scope 做最小权限校验。
 */
export const AGENT_SCOPES = ['tasks:read', 'tasks:write', 'lists:read'] as const

export type AgentScope = (typeof AGENT_SCOPES)[number]

/**
 * 对外返回的 agent 信息；不包含 token 哈希与明文。
 */
export interface AgentSummary {
    id: string
    name: string
    scopes: AgentScope[]
    monthlyBudgetUsd: number | null
    enabled: boolean
    lastUsedAt: string | null
    createdAt: string
    updatedAt: string
}

/**
 * 创建 agent 时一次性返回的明文 token。
 */
export interface AgentWithToken extends AgentSummary {
    token: string
}
