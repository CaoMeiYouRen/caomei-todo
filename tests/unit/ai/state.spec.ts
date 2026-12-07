import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent } from '../../../server/services/agents'
import { assignTask } from '../../../server/services/ai/assignment'
import {
    assertTransition,
    completeAssignment,
    computeRetryAt,
    failAssignment,
    MAX_ASSIGNMENT_ATTEMPTS,
} from '../../../server/services/ai/state'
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
    agent: { id: string, token: string }
}

async function seedAssignedTask(): Promise<Seeded> {
    const list = await createList(dataSource, 'user-1', { name: '任务' })
    const task = await createTask(dataSource, 'user-1', list.id, { title: '调研 X' })
    const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read', 'tasks:write'] })
    await assignTask(dataSource, 'user-1', task.id, { agentId: agent.id })
    return { taskId: task.id, agent }
}

describe('状态机', () => {
    it('agent 只能 blocked_on_agent → awaiting_human', () => {
        expect(() => assertTransition('blocked_on_agent', 'awaiting_human', 'agent')).not.toThrow()
        expect(() => assertTransition('blocked_on_agent', 'done', 'agent'))
            .toThrowError(expect.objectContaining({ statusCode: 409 }))
        expect(() => assertTransition('todo', 'done', 'agent'))
            .toThrowError(expect.objectContaining({ statusCode: 409 }))
    })

    it('agent 完成后进入 awaiting_human，不能直接 done', async () => {
        const { taskId, agent } = await seedAssignedTask()

        const result = await completeAssignment(dataSource, { id: agent.id, ownerId: 'user-1' }, taskId)
        expect(result.task.status).toBe('awaiting_human')
        expect(result.task.completedAt).toBeNull()

        await expect(completeAssignment(dataSource, { id: agent.id, ownerId: 'user-1' }, taskId))
            .rejects.toMatchObject({ statusCode: 409 })
    })

    it('非本 agent 的任务返回 404', async () => {
        const { taskId } = await seedAssignedTask()
        const other = await createAgent(dataSource, 'user-1', { name: '另一个', scopes: ['tasks:read'] })

        await expect(completeAssignment(dataSource, { id: other.id, ownerId: 'user-1' }, taskId))
            .rejects.toMatchObject({ statusCode: 404 })
    })
})

describe('失败重试', () => {
    it('未达上限按退避生成新 attempt，任务保持 blocked_on_agent', async () => {
        const { taskId, agent } = await seedAssignedTask()
        const now = new Date('2026-12-07T10:00:00.000Z')

        const first = await failAssignment(
            dataSource,
            { id: agent.id, ownerId: 'user-1' },
            taskId,
            '工具超时',
            { now },
        )
        expect(first.exhausted).toBe(false)
        expect(first.task.status).toBe('blocked_on_agent')
        expect(first.assignment.attempt).toBe(2)
        expect(first.assignment.status).toBe('active')
        expect(first.assignment.nextRetryAt).toBe('2026-12-07T10:00:30.000Z')

        const history: Array<{ attempt: number, status: string, last_error: string | null }> = await dataSource.query(
            'SELECT attempt, status, last_error FROM task_assignments WHERE task_id = ? ORDER BY attempt ASC',
            [taskId],
        )
        expect(history[0]).toMatchObject({ attempt: 1, status: 'failed', last_error: '工具超时' })
        expect(history[1]).toMatchObject({ attempt: 2, status: 'active' })
    })

    it('退避时间按 attempt 翻倍', async () => {
        const now = new Date('2026-12-07T10:00:00.000Z')
        expect(computeRetryAt(1, now)).toBe('2026-12-07T10:00:30.000Z')
        expect(computeRetryAt(2, now)).toBe('2026-12-07T10:01:00.000Z')
        expect(computeRetryAt(3, now)).toBe('2026-12-07T10:02:00.000Z')
    })

    it('达到上限转 awaiting_human 并保留失败原因', async () => {
        const { taskId, agent } = await seedAssignedTask()
        for (let attempt = 1; attempt < MAX_ASSIGNMENT_ATTEMPTS; attempt += 1) {
            await failAssignment(dataSource, { id: agent.id, ownerId: 'user-1' }, taskId, `失败 ${attempt}`)
        }

        const exhausted = await failAssignment(
            dataSource,
            { id: agent.id, ownerId: 'user-1' },
            taskId,
            '最后一次失败',
        )
        expect(exhausted.exhausted).toBe(true)
        expect(exhausted.task.status).toBe('awaiting_human')
        expect(exhausted.assignment.status).toBe('failed')
        expect(exhausted.assignment.lastError).toBe('最后一次失败')

        const task = await getTask(dataSource, 'user-1', taskId)
        expect(task.status).toBe('awaiting_human')
    })
})
