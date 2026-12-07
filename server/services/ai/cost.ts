import { createError } from 'h3'
import type { DataSource } from 'typeorm'

export type BudgetState = 'unlimited' | 'forbidden' | 'ok' | 'exceeded'

export interface AgentUsage {
    month: string
    budgetUsd: number | null
    usedUsd: number
    remainingUsd: number | null
    tokensIn: number
    tokensOut: number
    runs: number
    budgetState: BudgetState
}

interface AgentBudgetRow {
    id: string
    monthly_budget_usd: number | null
}

interface UsageRow {
    tokens_in: number | null
    tokens_out: number | null
    cost_usd: number | null
    runs: number
}

function currentMonth(now = new Date()): string {
    return now.toISOString().slice(0, 7)
}

function monthRange(month: string): { start: string, end: string } {
    const [yearText, monthText] = month.split('-')
    const year = Number(yearText)
    const monthIndex = Number(monthText) - 1
    if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
        throw createError({ statusCode: 400, statusMessage: 'month 需为 YYYY-MM' })
    }
    const start = new Date(Date.UTC(year, monthIndex, 1)).toISOString()
    const end = new Date(Date.UTC(year, monthIndex + 1, 1)).toISOString()
    return { start, end }
}

async function selectAgentBudget(dataSource: DataSource, ownerId: string, agentId: string): Promise<AgentBudgetRow> {
    const rows: AgentBudgetRow[] = await dataSource.query(
        `SELECT id, monthly_budget_usd FROM agents
         WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
        [agentId, ownerId],
    )
    const row = rows[0]
    if (!row) {
        throw createError({ statusCode: 404, statusMessage: 'Agent 不存在' })
    }
    return row
}

/**
 * 按 agent + 自然月（UTC）汇总 tokens 与成本。
 */
export async function getAgentUsage(
    dataSource: DataSource,
    ownerId: string,
    agentId: string,
    month = currentMonth(),
): Promise<AgentUsage> {
    const agent = await selectAgentBudget(dataSource, ownerId, agentId)
    const { start, end } = monthRange(month)

    const rows: UsageRow[] = await dataSource.query(
        `SELECT COALESCE(SUM(tokens_in), 0) AS tokens_in,
                COALESCE(SUM(tokens_out), 0) AS tokens_out,
                COALESCE(SUM(cost_usd), 0) AS cost_usd,
                COUNT(*) AS runs
         FROM ai_runs
         WHERE agent_id = ? AND started_at >= ? AND started_at < ?`,
        [agentId, start, end],
    )
    const usage = rows[0] ?? { tokens_in: 0, tokens_out: 0, cost_usd: 0, runs: 0 }
    const budgetUsd = agent.monthly_budget_usd === null ? null : Number(agent.monthly_budget_usd)
    const usedUsd = Math.round(Number(usage.cost_usd ?? 0) * 1_000_000) / 1_000_000

    let budgetState: BudgetState = 'ok'
    if (budgetUsd === null) {
        budgetState = 'unlimited'
    } else if (budgetUsd <= 0) {
        budgetState = 'forbidden'
    } else if (usedUsd >= budgetUsd) {
        budgetState = 'exceeded'
    }

    return {
        month,
        budgetUsd,
        usedUsd,
        remainingUsd: budgetUsd === null ? null : Math.max(Math.round((budgetUsd - usedUsd) * 1_000_000) / 1_000_000, 0),
        tokensIn: Number(usage.tokens_in ?? 0),
        tokensOut: Number(usage.tokens_out ?? 0),
        runs: Number(usage.runs ?? 0),
        budgetState,
    }
}

export interface BudgetDecision {
    state: BudgetState
    message: string | null
    usage: AgentUsage
}

/**
 * 新指派 / 运行前的预算判断；null = 不限额，0 = 禁止。
 */
export async function getBudgetDecision(
    dataSource: DataSource,
    ownerId: string,
    agentId: string,
): Promise<BudgetDecision> {
    const usage = await getAgentUsage(dataSource, ownerId, agentId)
    if (usage.budgetState === 'forbidden') {
        return { state: usage.budgetState, message: 'Agent 月度预算为 0，禁止新指派', usage }
    }
    if (usage.budgetState === 'exceeded') {
        return { state: usage.budgetState, message: 'Agent 月度预算已用尽', usage }
    }
    return { state: usage.budgetState, message: null, usage }
}

/**
 * 拒绝新指派：预算为 0 或已用尽时 409。
 */
export async function assertBudgetAvailable(
    dataSource: DataSource,
    ownerId: string,
    agentId: string,
): Promise<void> {
    const decision = await getBudgetDecision(dataSource, ownerId, agentId)
    if (decision.message) {
        throw createError({ statusCode: 409, statusMessage: decision.message })
    }
}
