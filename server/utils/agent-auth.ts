import { createError, getHeader, type H3Event } from 'h3'
import type { DataSource } from 'typeorm'
import type { AgentScope } from '../../shared/types/agents'
import { getDataSource } from '../database'
import { type AgentRow, mapAgent } from '../services/agents'
import { getEnv } from '../../shared/validation/env'
import { hashAgentToken, parseAgentToken, verifyAgentTokenHash } from '../services/agents/token'

export interface AgentPrincipal {
    id: string
    ownerId: string
    name: string
    scopes: AgentScope[]
}

const RATE_WINDOW_MS = 60_000
const rateWindows = new Map<string, { startedAt: number, count: number }>()

/**
 * 解析 `Authorization: Bearer <token>`；缺失或格式错误返回 null。
 */
export function parseBearerToken(header: string | undefined): string | null {
    if (!header) {
        return null
    }
    const match = /^Bearer\s+(.+)$/i.exec(header.trim())
    const token = match?.[1]?.trim()
    return token || null
}

function unauthorized(): never {
    throw createError({ statusCode: 401, statusMessage: '无效的 agent token' })
}

/**
 * 按 agent 的固定窗口限流；只统计已通过鉴权的调用。
 */
export function checkAgentRateLimit(agentId: string, now = Date.now()): void {
    const limit = getEnv().AGENT_RATE_LIMIT_PER_MINUTE
    const current = rateWindows.get(agentId)
    if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
        rateWindows.set(agentId, { startedAt: now, count: 1 })
        return
    }
    current.count += 1
    if (current.count > limit) {
        throw createError({ statusCode: 429, statusMessage: 'agent 请求过于频繁' })
    }
}

/**
 * 仅用于测试：清空限流窗口。
 */
export function resetAgentRateLimit(): void {
    rateWindows.clear()
}

function pruneRateWindows(now: number): void {
    if (rateWindows.size < 10_000) {
        return
    }
    for (const [agentId, window] of rateWindows) {
        if (now - window.startedAt >= RATE_WINDOW_MS) {
            rateWindows.delete(agentId)
        }
    }
}

/**
 * 校验 token 并返回 agent principal；缺失、格式错误、未知、已禁用与哈希不符统一 401。
 *
 * 鉴权失败不写任何业务数据；成功时更新 last_used_at。
 */
export async function authenticateAgentToken(
    dataSource: DataSource,
    token: string | null,
    now = Date.now(),
): Promise<AgentPrincipal> {
    if (!token) {
        unauthorized()
    }
    const parsed = parseAgentToken(token)
    if (!parsed) {
        unauthorized()
    }

    const rows: AgentRow[] = await dataSource.query(
        `SELECT id, owner_id, name, token_hash, scopes, monthly_budget_usd, enabled, last_used_at, created_at, updated_at, deleted_at
         FROM agents
         WHERE id = ? AND deleted_at IS NULL`,
        [parsed.agentId],
    )
    const row = rows[0]
    if (!row) {
        unauthorized()
    }
    if (!verifyAgentTokenHash(row.token_hash, hashAgentToken(token))) {
        unauthorized()
    }
    const agent = mapAgent(row)
    if (!agent.enabled) {
        unauthorized()
    }

    checkAgentRateLimit(agent.id, now)
    pruneRateWindows(now)
    await dataSource.query(
        'UPDATE agents SET last_used_at = ? WHERE id = ?',
        [new Date(now).toISOString(), agent.id],
    )

    return {
        id: agent.id,
        ownerId: row.owner_id,
        name: agent.name,
        scopes: agent.scopes,
    }
}

/**
 * 校验 agent 是否具备指定 scope；不足时 403。
 */
export function assertAgentScope(agent: AgentPrincipal, scope: AgentScope): void {
    if (!agent.scopes.includes(scope)) {
        throw createError({ statusCode: 403, statusMessage: `agent 缺少 ${scope} 权限` })
    }
}

/**
 * 从请求头读取并认证 agent；供 MCP HTTP 与内部接口共用。
 */
export async function requireAgent(event: H3Event): Promise<AgentPrincipal> {
    const token = parseBearerToken(getHeader(event, 'authorization'))
    const dataSource = await getDataSource()
    return authenticateAgentToken(dataSource, token)
}

/**
 * 认证后立即校验 scope，减少调用方遗漏。
 */
export async function requireAgentScope(event: H3Event, scope: AgentScope): Promise<AgentPrincipal> {
    const agent = await requireAgent(event)
    assertAgentScope(agent, scope)
    return agent
}
