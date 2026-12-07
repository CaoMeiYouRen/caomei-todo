import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent } from '../../../server/services/agents'
import { listAuditForOwner, withAgentAudit } from '../../../server/services/ai/audit'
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

async function seedAgent(ownerId: string, name: string): Promise<string> {
    const created = await createAgent(dataSource, ownerId, { name, scopes: ['tasks:read'] })
    return created.id
}

describe('MCP 审计', () => {
    it('成功与失败都记录参数摘要，不记录堆栈', async () => {
        const agentId = await seedAgent('user-1', '助手')
        const agent = { id: agentId, ownerId: 'user-1' }

        await withAgentAudit(dataSource, agent, 'tasks_list', { limit: 10 }, async () => ['task-1'])
        await expect(withAgentAudit(dataSource, agent, 'tasks_update', { taskId: 'task-1', fields: ['title'] }, async () => {
            throw new Error('任务不存在')
        })).rejects.toThrow('任务不存在')

        const rows: Array<{ action: string, entity: string, entity_id: string | null, meta: string }> = await dataSource.query(
            'SELECT action, entity, entity_id, meta FROM audit_log ORDER BY at ASC',
        )
        expect(rows).toHaveLength(2)
        expect(rows[0]?.action).toBe('tasks_list')
        expect(JSON.parse(rows[0]!.meta)).toMatchObject({ limit: 10, outcome: 'succeeded' })
        expect(rows[1]?.action).toBe('tasks_update')
        expect(rows[1]?.entity_id).toBe('task-1')
        const failedMeta = JSON.parse(rows[1]!.meta) as Record<string, unknown>
        expect(failedMeta).toMatchObject({ outcome: 'failed', error: '任务不存在' })
        expect(failedMeta.error).not.toContain('at ') // 不记录堆栈
    })

    it('跨 owner 审计不可见', async () => {
        const mine = await seedAgent('user-1', '我的助手')
        const other = await seedAgent('user-2', '他人助手')

        await withAgentAudit(dataSource, { id: mine, ownerId: 'user-1' }, 'tasks_list', {}, async () => [])
        await withAgentAudit(dataSource, { id: other, ownerId: 'user-2' }, 'tasks_list', {}, async () => [])

        const mineAudit = await listAuditForOwner(dataSource, 'user-1')
        expect(mineAudit).toHaveLength(1)
        expect(mineAudit[0]?.actorId).toBe(mine)
        expect(mineAudit[0]?.actorName).toBe('我的助手')

        const otherAudit = await listAuditForOwner(dataSource, 'user-2')
        expect(otherAudit).toHaveLength(1)
        expect(otherAudit[0]?.actorId).toBe(other)
    })
})
