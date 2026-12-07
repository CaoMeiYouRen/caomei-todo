import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent } from '../../../server/services/agents'
import { assignTask } from '../../../server/services/ai/assignment'
import {
    completeTaskForAgent,
    createTaskForAgent,
    getAgendaForAgent,
    listTasksForAgent,
    listsOverviewForAgent,
    searchTasksForAgent,
    updateTaskForAgent,
} from '../../../server/services/ai/agent-tools'
import { listArtifacts } from '../../../server/services/ai/artifacts'
import { createList } from '../../../server/services/lists'
import { createTask } from '../../../server/services/tasks'
import { localDayStartIso } from '../../../shared/utils/dates'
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
    agent: { id: string, ownerId: string }
    listId: string
}

async function seedAgent(): Promise<Seeded> {
    const list = await createList(dataSource, 'user-1', { name: '任务' })
    const created = await createAgent(dataSource, 'user-1', {
        name: '助手',
        scopes: ['tasks:read', 'tasks:write', 'lists:read'],
    })
    return { agent: { id: created.id, ownerId: 'user-1' }, listId: list.id }
}

describe('agent 任务工具', () => {
    it('tasks_create 使用 clientRequestId 幂等', async () => {
        const { agent, listId } = await seedAgent()

        const first = await createTaskForAgent(dataSource, agent, {
            clientRequestId: 'req-1',
            title: '调研 X',
            listId,
        })
        const second = await createTaskForAgent(dataSource, agent, {
            clientRequestId: 'req-1',
            title: '调研 X',
            listId,
        })
        expect(second.id).toBe(first.id)

        const rows: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM tasks WHERE title = ?',
            ['调研 X'],
        )
        expect(Number(rows[0]?.count)).toBe(1)

        await expect(createTaskForAgent(dataSource, agent, {
            clientRequestId: 'req-1',
            title: '不同参数',
            listId,
        })).rejects.toMatchObject({ statusCode: 409 })
    })

    it('tasks_list 支持状态、列表与 limit 过滤', async () => {
        const { agent, listId } = await seedAgent()
        await createTask(dataSource, 'user-1', listId, { title: '待办' })
        const done = await createTask(dataSource, 'user-1', listId, { title: '已完成' })
        await dataSource.query('UPDATE tasks SET status = ? WHERE id = ?', ['done', done.id])

        const all = await listTasksForAgent(dataSource, agent, { listId })
        expect(all).toHaveLength(2)

        const todo = await listTasksForAgent(dataSource, agent, { status: 'todo' })
        expect(todo.map((task) => task.title)).toEqual(['待办'])

        const limited = await listTasksForAgent(dataSource, agent, { limit: 1 })
        expect(limited).toHaveLength(1)
    })

    it('tasks_update 只更新白名单字段并追加产物', async () => {
        const { agent, listId } = await seedAgent()
        const task = await createTask(dataSource, 'user-1', listId, { title: '原任务' })
        await assignTask(dataSource, 'user-1', task.id, { agentId: agent.id })

        const updated = await updateTaskForAgent(dataSource, agent, task.id, {
            title: '改名',
            notes: '补充备注',
            artifacts: [{ kind: 'summary', label: '摘要', location: '结论' }],
        })
        expect(updated.title).toBe('改名')
        expect(updated.notes).toBe('补充备注')

        const artifacts = await listArtifacts(dataSource, 'user-1', task.id)
        expect(artifacts.map((artifact) => artifact.label)).toEqual(['摘要'])
    })

    it('未指派任务不能更新或完成', async () => {
        const { agent, listId } = await seedAgent()
        const task = await createTask(dataSource, 'user-1', listId, { title: '未指派' })

        await expect(updateTaskForAgent(dataSource, agent, task.id, { title: '越权' }))
            .rejects.toMatchObject({ statusCode: 409 })
        await expect(completeTaskForAgent(dataSource, agent, task.id))
            .rejects.toMatchObject({ statusCode: 409 })
    })

    it('tasks_complete 只把任务转为 awaiting_human', async () => {
        const { agent, listId } = await seedAgent()
        const task = await createTask(dataSource, 'user-1', listId, { title: '待完成' })
        await assignTask(dataSource, 'user-1', task.id, { agentId: agent.id })

        const completed = await completeTaskForAgent(dataSource, agent, task.id)
        expect(completed.status).toBe('awaiting_human')
    })

    it('tasks_agenda 返回今天与逾期结论', async () => {
        const { agent, listId } = await seedAgent()
        const today = '2026-12-07'
        const todayStart = localDayStartIso(today)
        const yesterday = new Date(Date.parse(todayStart) - 24 * 60 * 60 * 1000).toISOString()
        const laterToday = new Date(Date.parse(todayStart) + 60 * 60 * 1000).toISOString()

        await createTask(dataSource, 'user-1', listId, { title: '逾期任务', dueAt: yesterday })
        await createTask(dataSource, 'user-1', listId, { title: '今天任务', dueAt: laterToday })

        const agenda = await getAgendaForAgent(dataSource, agent, today)
        expect(agenda.todayCount).toBe(1)
        expect(agenda.overdueCount).toBe(1)
        expect(agenda.overdue[0]?.title).toBe('逾期任务')
        expect(agenda.summary).toContain('今天 1 条')
        expect(agenda.summary).toContain('逾期 1 条')
    })

    it('tasks_search 与 lists_overview 可用', async () => {
        const { agent, listId } = await seedAgent()
        await createTask(dataSource, 'user-1', listId, { title: '苹果采购' })
        await createTask(dataSource, 'user-1', listId, { title: '香蕉采购' })

        const found = await searchTasksForAgent(dataSource, agent, { query: '苹果' })
        expect(found.map((task) => task.title)).toEqual(['苹果采购'])

        const overview = await listsOverviewForAgent(dataSource, agent) as {
            totalLists: number
            lists: Array<{ id: string, incompleteTasks: number }>
        }
        expect(overview.totalLists).toBe(1)
        expect(overview.lists[0]?.id).toBe(listId)
        expect(overview.lists[0]?.incompleteTasks).toBe(2)
    })
})
