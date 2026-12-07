import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import { AGENT_SCOPES, type AgentScope, type AgentSummary, type AgentWithToken } from '../../../shared/types/agents'
import type { CreateAgentInput, UpdateAgentInput } from '../../../shared/validation/agents'
import { uuidv7 } from '../../utils/id'
import { generateAgentToken, hashAgentToken } from './token'

export interface AgentRow {
    id: string
    owner_id: string
    name: string
    token_hash: string
    scopes: string
    monthly_budget_usd: number | null
    enabled: number | boolean
    last_used_at: string | null
    created_at: string
    updated_at: string
    deleted_at: string | null
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

function parseScopes(value: string): AgentScope[] {
    try {
        const parsed: unknown = JSON.parse(value)
        if (!Array.isArray(parsed)) {
            return []
        }
        return parsed.filter((item): item is AgentScope => AGENT_SCOPES.includes(item as AgentScope))
    } catch {
        return []
    }
}

export function mapAgent(row: AgentRow): AgentSummary {
    return {
        id: row.id,
        name: row.name,
        scopes: parseScopes(row.scopes),
        monthlyBudgetUsd: row.monthly_budget_usd === null ? null : Number(row.monthly_budget_usd),
        enabled: Boolean(row.enabled),
        lastUsedAt: row.last_used_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    }
}

async function selectAgent(dataSource: DataSource, ownerId: string, agentId: string): Promise<AgentRow> {
    const rows: AgentRow[] = await dataSource.query(
        `SELECT id, owner_id, name, token_hash, scopes, monthly_budget_usd, enabled, last_used_at, created_at, updated_at, deleted_at
         FROM agents
         WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
        [agentId, ownerId],
    )
    const row = rows[0]
    if (!row) {
        notFound('Agent 不存在')
    }
    return row
}

export async function listAgents(dataSource: DataSource, ownerId: string): Promise<AgentSummary[]> {
    const rows: AgentRow[] = await dataSource.query(
        `SELECT id, owner_id, name, token_hash, scopes, monthly_budget_usd, enabled, last_used_at, created_at, updated_at, deleted_at
         FROM agents
         WHERE owner_id = ? AND deleted_at IS NULL
         ORDER BY created_at DESC`,
        [ownerId],
    )
    return rows.map(mapAgent)
}

export async function createAgent(
    dataSource: DataSource,
    ownerId: string,
    input: CreateAgentInput,
): Promise<AgentWithToken> {
    const id = uuidv7()
    const token = generateAgentToken(id)
    const now = nowIso()
    const scopes = JSON.stringify(input.scopes)
    await dataSource.query(
        `INSERT INTO agents (id, owner_id, name, token_hash, scopes, monthly_budget_usd, enabled, last_used_at, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, NULL, ?, ?, NULL)`,
        [id, ownerId, input.name, hashAgentToken(token), scopes, input.monthlyBudgetUsd ?? null, now, now],
    )
    const row = await selectAgent(dataSource, ownerId, id)
    return { ...mapAgent(row), token }
}

export async function updateAgent(
    dataSource: DataSource,
    ownerId: string,
    agentId: string,
    input: UpdateAgentInput,
): Promise<AgentSummary> {
    const existing = await selectAgent(dataSource, ownerId, agentId)
    const clauses: string[] = []
    const params: unknown[] = []
    if (input.name !== undefined) {
        clauses.push('name = ?')
        params.push(input.name)
    }
    if (input.scopes !== undefined) {
        clauses.push('scopes = ?')
        params.push(JSON.stringify(input.scopes))
    }
    if (input.monthlyBudgetUsd !== undefined) {
        clauses.push('monthly_budget_usd = ?')
        params.push(input.monthlyBudgetUsd)
    }
    if (input.enabled !== undefined) {
        clauses.push('enabled = ?')
        params.push(input.enabled ? 1 : 0)
    }
    clauses.push('updated_at = ?')
    params.push(nowIso())
    params.push(agentId, ownerId)
    await dataSource.query(
        `UPDATE agents SET ${clauses.join(', ')} WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
        params,
    )
    const updated = await selectAgent(dataSource, ownerId, existing.id)
    return mapAgent(updated)
}

/**
 * 轮换 token：旧 token 立即失效，新明文只返回一次。
 */
export async function rotateAgentToken(
    dataSource: DataSource,
    ownerId: string,
    agentId: string,
): Promise<AgentWithToken> {
    const existing = await selectAgent(dataSource, ownerId, agentId)
    const token = generateAgentToken(existing.id)
    await dataSource.query(
        'UPDATE agents SET token_hash = ?, updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [hashAgentToken(token), nowIso(), agentId, ownerId],
    )
    const row = await selectAgent(dataSource, ownerId, agentId)
    return { ...mapAgent(row), token }
}

/**
 * 软删除；保留记录用于审计，token 立即不可用。
 */
export async function deleteAgent(dataSource: DataSource, ownerId: string, agentId: string): Promise<void> {
    await selectAgent(dataSource, ownerId, agentId)
    const now = nowIso()
    await dataSource.query(
        'UPDATE agents SET deleted_at = ?, enabled = 0, updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [now, now, agentId, ownerId],
    )
}
