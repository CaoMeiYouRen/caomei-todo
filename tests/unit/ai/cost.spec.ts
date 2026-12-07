import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent, updateAgent } from '../../../server/services/agents'
import { assignTask } from '../../../server/services/ai/assignment'
import { getAgentUsage, getBudgetDecision } from '../../../server/services/ai/cost'
import { startRun, updateRun } from '../../../server/services/ai/runs'
import { createList } from '../../../server/services/lists'
import { createTask, getTask } from '../../../server/services/tasks'
import { resetEnvCache } from '../../../shared/validation/env'

let dataSource: DataSource
const originalEnv = {
    SESSION_SECRET: process.env.SESSION_SECRET,
    MCP_TOKEN_PEPPER: process.env.MCP_TOKEN_PEPPER,
}

beforeAll(() => {
    process.env.SESSION_SECRET = 'x'.repeat(32)
    process.env.MCP_TOKEN_PEPPER = 'p'.repeat(32)
    resetEnvCache()
})

afterAll(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
        if (value === undefined) {
            delete process.env[key]
        } else {
            process.env[key] = value
        }
    }
    resetEnvCache()
})

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
})

interface Seeded {
    taskId: string
    agent: { id: string, ownerId: string }
}

async function seedAssignedTask(budget: number | null): Promise<Seeded> {
    const list = await createList(dataSource, 'user-1', { name: '任务' })
    const task = await createTask(dataSource, 'user-1', list.id, { title: '调研 X' })
    const created = await createAgent(dataSource, 'user-1', {
        name: '助手',
        scopes: ['tasks:read', 'tasks:write'],
        monthlyBudgetUsd: budget,
    })
    const agent = { id: created.id, ownerId: 'user-1' }
    await assignTask(dataSource, 'user-1', task.id, { agentId: created.id })
    return { taskId: task.id, agent }
}

describe('预算与月度汇总', () => {
    it('null 不限额、0 禁止、超限标记 exceeded', async () => {
        const unlimited = await createAgent(dataSource, 'user-1', {
            name: '不限额',
            scopes: ['tasks:read'],
            monthlyBudgetUsd: null,
        })
        const forbidden = await createAgent(dataSource, 'user-1', {
            name: '禁止',
            scopes: ['tasks:read'],
            monthlyBudgetUsd: 0,
        })

        expect((await getAgentUsage(dataSource, 'user-1', unlimited.id)).budgetState).toBe('unlimited')
        expect((await getAgentUsage(dataSource, 'user-1', forbidden.id)).budgetState).toBe('forbidden')

        const decision = await getBudgetDecision(dataSource, 'user-1', forbidden.id)
        expect(decision.message).toContain('禁止新指派')
    })

    it('预算为 0 时拒绝新指派', async () => {
        const list = await createList(dataSource, 'user-1', { name: '任务' })
        const task = await createTask(dataSource, 'user-1', list.id, { title: '任务' })
        const agent = await createAgent(dataSource, 'user-1', {
            name: '禁止',
            scopes: ['tasks:read'],
            monthlyBudgetUsd: 0,
        })

        await expect(assignTask(dataSource, 'user-1', task.id, { agentId: agent.id }))
            .rejects.toMatchObject({ statusCode: 409 })
    })

    it('运行成本按 tokens 计算，月度汇总与明细一致', async () => {
        const { taskId, agent } = await seedAssignedTask(10)
        const run = await startRun(dataSource, agent, { taskId, model: 'gpt-5' })
        const updated = await updateRun(dataSource, agent, run.id, {
            tokensIn: 1_000_000,
            tokensOut: 1_000_000,
            status: 'succeeded',
        })
        expect(updated.costUsd).toBe(11.25)

        const usage = await getAgentUsage(dataSource, 'user-1', agent.id)
        expect(usage.usedUsd).toBe(11.25)
        expect(usage.tokensIn).toBe(1_000_000)
        expect(usage.tokensOut).toBe(1_000_000)
        expect(usage.budgetState).toBe('exceeded')
        expect(usage.remainingUsd).toBe(0)

        await dataSource.query(
            'UPDATE ai_runs SET started_at = ? WHERE id = ?',
            ['2020-01-01T00:00:00.000Z', run.id],
        )
        const empty = await getAgentUsage(dataSource, 'user-1', agent.id)
        expect(empty.usedUsd).toBe(0)
        expect(empty.budgetState).toBe('ok')
    })

    it('超预算时进行中任务转 awaiting_human 并写原因', async () => {
        const { taskId, agent } = await seedAssignedTask(5)
        await updateAgent(dataSource, 'user-1', agent.id, { monthlyBudgetUsd: 0 })

        await expect(startRun(dataSource, agent, { taskId })).rejects.toMatchObject({ statusCode: 409 })
        const task = await getTask(dataSource, 'user-1', taskId)
        expect(task.status).toBe('awaiting_human')

        const rows: Array<{ status: string, last_error: string | null }> = await dataSource.query(
            'SELECT status, last_error FROM task_assignments WHERE task_id = ? ORDER BY attempt DESC LIMIT 1',
            [taskId],
        )
        expect(rows[0]?.status).toBe('failed')
        expect(rows[0]?.last_error).toContain('预算')
    })

    it('未知模型在更新运行时返回 400', async () => {
        const { taskId, agent } = await seedAssignedTask(10)
        const run = await startRun(dataSource, agent, { taskId, model: 'unknown-model' })

        await expect(updateRun(dataSource, agent, run.id, { tokensIn: 100, tokensOut: 100 }))
            .rejects.toMatchObject({ statusCode: 400 })
    })
})
