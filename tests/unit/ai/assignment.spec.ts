import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent } from '../../../server/services/agents'
import { assignTask, reassignTask, rejectTask } from '../../../server/services/ai/assignment'
import { createList } from '../../../server/services/lists'
import { createStep, createTask, getTask, updateTask } from '../../../server/services/tasks'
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

async function seedTask(title = '调研 X 并写一页摘要'): Promise<string> {
    const list = await createList(dataSource, 'user-1', { name: '任务' })
    const task = await createTask(dataSource, 'user-1', list.id, {
        title,
        notes: '优先引用官方文档',
    })
    await createStep(dataSource, 'user-1', task.id, { title: '收集 3 个来源' })
    return task.id
}

describe('任务指派', () => {
    it('指派写入快照并进入 blocked_on_agent', async () => {
        const taskId = await seedTask()
        const agent = await createAgent(dataSource, 'user-1', { name: '调研助手', scopes: ['tasks:read', 'tasks:write'] })

        const assignment = await assignTask(dataSource, 'user-1', taskId, { agentId: agent.id })

        expect(assignment.attempt).toBe(1)
        expect(assignment.status).toBe('active')
        expect(assignment.agentId).toBe(agent.id)
        expect(assignment.snapshot.title).toBe('调研 X 并写一页摘要')
        expect(assignment.snapshot.notes).toBe('优先引用官方文档')
        expect(assignment.snapshot.steps).toEqual(['收集 3 个来源'])
        expect(assignment.snapshot.acceptance[0]?.type).toBe('assertion')

        const task = await getTask(dataSource, 'user-1', taskId)
        expect(task.status).toBe('blocked_on_agent')
        const rows: Array<{ assignee_type: string, assignee_id: string }> = await dataSource.query(
            'SELECT assignee_type, assignee_id FROM tasks WHERE id = ?',
            [taskId],
        )
        expect(rows[0]).toEqual({ assignee_type: 'agent', assignee_id: agent.id })
    })

    it('拒绝重复指派、跨用户与禁用 agent', async () => {
        const taskId = await seedTask()
        const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read'] })
        const other = await createAgent(dataSource, 'user-2', { name: '他人', scopes: ['tasks:read'] })

        await expect(assignTask(dataSource, 'user-1', taskId, { agentId: other.id }))
            .rejects.toMatchObject({ statusCode: 404 })

        await assignTask(dataSource, 'user-1', taskId, { agentId: agent.id })
        await expect(assignTask(dataSource, 'user-1', taskId, { agentId: agent.id }))
            .rejects.toMatchObject({ statusCode: 409 })

        const secondTask = await seedTask('第二个任务')
        await dataSource.query('UPDATE agents SET enabled = 0 WHERE id = ?', [agent.id])
        await expect(assignTask(dataSource, 'user-1', secondTask, { agentId: agent.id }))
            .rejects.toMatchObject({ statusCode: 400 })
    })

    it('跨用户任务返回 404', async () => {
        const taskId = await seedTask()
        const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read'] })

        await expect(assignTask(dataSource, 'user-2', taskId, { agentId: agent.id }))
            .rejects.toMatchObject({ statusCode: 404 })
    })

    it('重新指派生成新 attempt 并保留旧快照', async () => {
        const taskId = await seedTask()
        const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read'] })
        const first = await assignTask(dataSource, 'user-1', taskId, { agentId: agent.id })

        await updateTask(dataSource, 'user-1', taskId, { status: 'awaiting_human' })
        const second = await reassignTask(dataSource, 'user-1', taskId, {
            agentId: agent.id,
            acceptance: [{ type: 'assertion', value: '摘要包含结论与风险' }],
        })

        expect(second.attempt).toBe(2)
        expect(second.status).toBe('active')
        expect(second.snapshot.acceptance).toEqual([{ type: 'assertion', value: '摘要包含结论与风险' }])

        const history: Array<{ id: string, status: string, snapshot: string }> = await dataSource.query(
            'SELECT id, status, snapshot FROM task_assignments WHERE task_id = ? ORDER BY attempt ASC',
            [taskId],
        )
        expect(history).toHaveLength(2)
        expect(history[0]?.id).toBe(first.id)
        expect(history[0]?.status).toBe('superseded')
        expect(JSON.parse(history[0]!.snapshot).title).toBe('调研 X 并写一页摘要')

        const task = await getTask(dataSource, 'user-1', taskId)
        expect(task.status).toBe('blocked_on_agent')
    })

    it('驳回记录原因、回到 blocked_on_agent 并生成新 attempt', async () => {
        const taskId = await seedTask()
        const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read'] })
        const first = await assignTask(dataSource, 'user-1', taskId, { agentId: agent.id })
        await updateTask(dataSource, 'user-1', taskId, { status: 'awaiting_human' })

        const rejected = await rejectTask(dataSource, 'user-1', taskId, { reason: '缺少风险章节' })

        expect(rejected.attempt).toBe(2)
        expect(rejected.status).toBe('active')
        expect(rejected.snapshot).toEqual(first.snapshot)

        const history: Array<{ attempt: number, status: string, rejection_reason: string | null }> = await dataSource.query(
            'SELECT attempt, status, rejection_reason FROM task_assignments WHERE task_id = ? ORDER BY attempt ASC',
            [taskId],
        )
        expect(history[0]).toMatchObject({ attempt: 1, status: 'rejected', rejection_reason: '缺少风险章节' })
        expect(history[1]).toMatchObject({ attempt: 2, status: 'active', rejection_reason: null })

        const task = await getTask(dataSource, 'user-1', taskId)
        expect(task.status).toBe('blocked_on_agent')
    })

    it('非 awaiting_human 任务不能驳回', async () => {
        const taskId = await seedTask()
        const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read'] })
        await assignTask(dataSource, 'user-1', taskId, { agentId: agent.id })

        await expect(rejectTask(dataSource, 'user-1', taskId, { reason: '不行' }))
            .rejects.toMatchObject({ statusCode: 409 })
    })
})
