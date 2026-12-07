import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent } from '../../../server/services/agents'
import { assignTask } from '../../../server/services/ai/assignment'
import { createArtifact } from '../../../server/services/ai/artifacts'
import { listReviewQueue } from '../../../server/services/ai/review'
import { startRun } from '../../../server/services/ai/runs'
import { completeAssignment, confirmAssignment, failAssignment } from '../../../server/services/ai/state'
import { createList } from '../../../server/services/lists'
import { createTask, deleteTask } from '../../../server/services/tasks'
import { resetEnvCache } from '../../../shared/validation/env'

let dataSource: DataSource
const originalEnv = {
    SESSION_SECRET: process.env.SESSION_SECRET,
    MCP_TOKEN_PEPPER: process.env.MCP_TOKEN_PEPPER,
    ARTIFACTS_DIR: process.env.ARTIFACTS_DIR,
}

beforeAll(() => {
    process.env.SESSION_SECRET = 'x'.repeat(32)
    process.env.MCP_TOKEN_PEPPER = 'p'.repeat(32)
    process.env.ARTIFACTS_DIR = './data/artifacts'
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

async function seedAwaitingTask(): Promise<Seeded> {
    const list = await createList(dataSource, 'user-1', { name: '任务' })
    const task = await createTask(dataSource, 'user-1', list.id, { title: '写一页摘要' })
    const created = await createAgent(dataSource, 'user-1', { name: '调研助手', scopes: ['tasks:read', 'tasks:write'] })
    const agent = { id: created.id, ownerId: 'user-1' }
    await assignTask(dataSource, 'user-1', task.id, { agentId: created.id })

    const run = await startRun(dataSource, agent, { taskId: task.id, model: 'test-model' })
    await dataSource.query('UPDATE ai_runs SET cost_usd = 0.42 WHERE id = ?', [run.id])
    await createArtifact(dataSource, agent, task.id, {
        kind: 'summary',
        label: '摘要',
        location: '三条结论',
    })
    await completeAssignment(dataSource, agent, task.id)

    return { taskId: task.id, agent }
}

describe('待验收队列', () => {
    it('包含任务、agent、attempt、产出物与成本', async () => {
        const { taskId } = await seedAwaitingTask()

        const queue = await listReviewQueue(dataSource, 'user-1')
        expect(queue).toHaveLength(1)
        expect(queue[0]).toMatchObject({
            taskId,
            title: '写一页摘要',
            agentName: '调研助手',
            attempt: 1,
            costUsd: 0.42,
        })
        expect(queue[0]?.artifacts.map((item) => item.label)).toEqual(['摘要'])
    })

    it('跨用户不可见，删除任务后移出队列', async () => {
        const { taskId } = await seedAwaitingTask()

        expect(await listReviewQueue(dataSource, 'user-2')).toHaveLength(0)

        await deleteTask(dataSource, 'user-1', taskId)
        expect(await listReviewQueue(dataSource, 'user-1')).toHaveLength(0)
    })

    it('确认后任务 done 并写 completed_at，指派结束', async () => {
        const { taskId } = await seedAwaitingTask()

        const confirmed = await confirmAssignment(dataSource, 'user-1', taskId)
        expect(confirmed.task.status).toBe('done')
        expect(confirmed.task.completedAt).toBeTruthy()
        expect(confirmed.assignment.status).toBe('completed')
        expect(confirmed.assignment.finishedAt).toBeTruthy()

        expect(await listReviewQueue(dataSource, 'user-1')).toHaveLength(0)
    })

    it('非 awaiting_human 任务不能确认', async () => {
        const list = await createList(dataSource, 'user-1', { name: '任务' })
        const task = await createTask(dataSource, 'user-1', list.id, { title: '还没开始' })

        await expect(confirmAssignment(dataSource, 'user-1', task.id))
            .rejects.toMatchObject({ statusCode: 409 })
    })

    it('失败达到上限后仍可验收与确认', async () => {
        const { taskId, agent } = await seedAwaitingTask()
        await dataSource.query('UPDATE tasks SET status = ? WHERE id = ?', ['blocked_on_agent', taskId])

        await failAssignment(dataSource, agent, taskId, '最后一次失败', { maxAttempts: 1 })

        const queue = await listReviewQueue(dataSource, 'user-1')
        const item = queue.find((entry) => entry.taskId === taskId)
        expect(item?.lastError).toBe('最后一次失败')

        const confirmed = await confirmAssignment(dataSource, 'user-1', taskId)
        expect(confirmed.task.status).toBe('done')
        expect(confirmed.assignment.status).toBe('completed')
    })
})
