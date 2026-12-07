import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent } from '../../../server/services/agents'
import { assignTask, reassignTask } from '../../../server/services/ai/assignment'
import { listRunsForTask, startRun, updateRun } from '../../../server/services/ai/runs'
import { createList } from '../../../server/services/lists'
import { createTask, updateTask } from '../../../server/services/tasks'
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
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
})

interface Seeded {
    taskId: string
    agent: { id: string, ownerId: string }
}

async function seedAssignedTask(): Promise<Seeded> {
    const list = await createList(dataSource, 'user-1', { name: '任务' })
    const task = await createTask(dataSource, 'user-1', list.id, { title: '调研 X' })
    const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read', 'tasks:write'] })
    await assignTask(dataSource, 'user-1', task.id, { agentId: agent.id })
    return { taskId: task.id, agent: { id: agent.id, ownerId: 'user-1' } }
}

describe('AI 运行记录', () => {
    it('开始时记录 attempt 与 running 状态，重复调用返回同一条', async () => {
        const { taskId, agent } = await seedAssignedTask()

        const first = await startRun(dataSource, agent, { taskId, model: 'test-model' })
        expect(first.status).toBe('running')
        expect(first.attempt).toBe(1)
        expect(first.model).toBe('test-model')
        expect(first.tokensIn).toBe(0)
        expect(first.finishedAt).toBeNull()

        const second = await startRun(dataSource, agent, { taskId, model: 'ignored' })
        expect(second.id).toBe(first.id)
        expect(second.model).toBe('test-model')

        const rows: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM ai_runs WHERE task_id = ?',
            [taskId],
        )
        expect(Number(rows[0]?.count)).toBe(1)
    })

    it('更新 tokens 与成功状态', async () => {
        const { taskId, agent } = await seedAssignedTask()
        const run = await startRun(dataSource, agent, { taskId, model: 'gpt-5' })

        const updated = await updateRun(dataSource, agent, run.id, {
            tokensIn: 120,
            tokensOut: 80,
            status: 'succeeded',
        })
        expect(updated.tokensIn).toBe(120)
        expect(updated.tokensOut).toBe(80)
        expect(updated.status).toBe('succeeded')
        expect(updated.finishedAt).toBeTruthy()
        expect(updated.costUsd).toBe(0.00095)
    })

    it('失败保留 last_error', async () => {
        const { taskId, agent } = await seedAssignedTask()
        const run = await startRun(dataSource, agent, { taskId })

        const failed = await updateRun(dataSource, agent, run.id, {
            status: 'failed',
            lastError: '模型超时',
        })
        expect(failed.status).toBe('failed')
        expect(failed.lastError).toBe('模型超时')
    })

    it('跨 agent 不可见、不可更新；已结束记录不可再改', async () => {
        const { taskId, agent } = await seedAssignedTask()
        const other = await createAgent(dataSource, 'user-2', { name: '他人', scopes: ['tasks:write'] })
        const run = await startRun(dataSource, agent, { taskId })

        await expect(updateRun(dataSource, { id: other.id }, run.id, { tokensIn: 1 }))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(listRunsForTask(dataSource, 'user-2', taskId))
            .rejects.toMatchObject({ statusCode: 404 })

        await updateRun(dataSource, agent, run.id, { status: 'succeeded' })
        await expect(updateRun(dataSource, agent, run.id, { tokensIn: 5 }))
            .rejects.toMatchObject({ statusCode: 409 })
    })

    it('重派后新 attempt 可再开一条运行记录', async () => {
        const { taskId, agent } = await seedAssignedTask()
        await startRun(dataSource, agent, { taskId })

        await updateTask(dataSource, 'user-1', taskId, { status: 'awaiting_human' })
        await reassignTask(dataSource, 'user-1', taskId, { agentId: agent.id })

        const second = await startRun(dataSource, agent, { taskId })
        expect(second.attempt).toBe(2)

        const runs = await listRunsForTask(dataSource, 'user-1', taskId)
        expect(runs.map((run) => run.attempt)).toEqual([1, 2])
    })

    it('未指派任务不能开始运行', async () => {
        const list = await createList(dataSource, 'user-1', { name: '任务' })
        const task = await createTask(dataSource, 'user-1', list.id, { title: '未指派' })
        const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:write'] })

        await expect(startRun(dataSource, { id: agent.id, ownerId: 'user-1' }, { taskId: task.id }))
            .rejects.toMatchObject({ statusCode: 409 })
    })
})
