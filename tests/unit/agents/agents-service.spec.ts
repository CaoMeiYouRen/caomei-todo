import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import {
    createAgent,
    deleteAgent,
    listAgents,
    rotateAgentToken,
    updateAgent,
} from '../../../server/services/agents'
import { generateAgentToken, hashAgentToken, parseAgentToken, verifyAgentTokenHash } from '../../../server/services/agents/token'
import { resetEnvCache } from '../../../shared/validation/env'

let dataSource: DataSource
const originalPepper = process.env.MCP_TOKEN_PEPPER
const originalSessionSecret = process.env.SESSION_SECRET

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
}

beforeAll(() => {
    process.env.SESSION_SECRET = 'x'.repeat(32)
    process.env.MCP_TOKEN_PEPPER = 'p'.repeat(32)
    resetEnvCache()
})

afterAll(() => {
    if (originalPepper === undefined) {
        delete process.env.MCP_TOKEN_PEPPER
    } else {
        process.env.MCP_TOKEN_PEPPER = originalPepper
    }
    if (originalSessionSecret === undefined) {
        delete process.env.SESSION_SECRET
    } else {
        process.env.SESSION_SECRET = originalSessionSecret
    }
    resetEnvCache()
})

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seedUser('user-1')
    await seedUser('user-2')
})

describe('agent 服务', () => {
    it('创建时返回一次明文 token，数据库只保存哈希', async () => {
        const created = await createAgent(dataSource, 'user-1', {
            name: '调研助手',
            scopes: ['tasks:read', 'tasks:write'],
            monthlyBudgetUsd: 5,
        })

        expect(created.token.startsWith(`mcp_${created.id}_`)).toBe(true)
        expect(created.scopes).toEqual(['tasks:read', 'tasks:write'])
        expect(created.monthlyBudgetUsd).toBe(5)
        expect(created.enabled).toBe(true)

        const rows: Array<{ token_hash: string, scopes: string }> = await dataSource.query(
            'SELECT token_hash, scopes FROM agents WHERE id = ?',
            [created.id],
        )
        expect(rows[0]?.token_hash).not.toBe(created.token)
        expect(rows[0]?.token_hash).toHaveLength(64)
        expect(hashAgentToken(created.token)).toBe(rows[0]?.token_hash)

        const summary = (await listAgents(dataSource, 'user-1'))[0]
        expect(summary).not.toHaveProperty('token')
        expect(summary).not.toHaveProperty('tokenHash')
    })

    it('按 owner 隔离，跨用户读写返回 404', async () => {
        const created = await createAgent(dataSource, 'user-1', { name: '我的 agent', scopes: ['tasks:read'] })
        expect(await listAgents(dataSource, 'user-2')).toHaveLength(0)

        await expect(updateAgent(dataSource, 'user-2', created.id, { name: '越权' }))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(rotateAgentToken(dataSource, 'user-2', created.id))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(deleteAgent(dataSource, 'user-2', created.id))
            .rejects.toMatchObject({ statusCode: 404 })
    })

    it('轮换后旧 token 哈希失效，新 token 可用', async () => {
        const created = await createAgent(dataSource, 'user-1', { name: '轮换', scopes: ['tasks:read'] })
        const rotated = await rotateAgentToken(dataSource, 'user-1', created.id)

        expect(rotated.token).not.toBe(created.token)
        const rows: Array<{ token_hash: string }> = await dataSource.query(
            'SELECT token_hash FROM agents WHERE id = ?',
            [created.id],
        )
        const storedHash = rows[0]!.token_hash
        expect(verifyAgentTokenHash(storedHash, hashAgentToken(created.token))).toBe(false)
        expect(verifyAgentTokenHash(storedHash, hashAgentToken(rotated.token))).toBe(true)
    })

    it('更新名称、scope、预算与启停状态', async () => {
        const created = await createAgent(dataSource, 'user-1', { name: '初始', scopes: ['tasks:read'] })
        const updated = await updateAgent(dataSource, 'user-1', created.id, {
            name: '改名',
            scopes: ['tasks:write'],
            monthlyBudgetUsd: 0,
            enabled: false,
        })

        expect(updated.name).toBe('改名')
        expect(updated.scopes).toEqual(['tasks:write'])
        expect(updated.monthlyBudgetUsd).toBe(0)
        expect(updated.enabled).toBe(false)
    })

    it('删除为软删除，记录保留且不可再访问', async () => {
        const created = await createAgent(dataSource, 'user-1', { name: '待删', scopes: ['tasks:read'] })
        await deleteAgent(dataSource, 'user-1', created.id)

        expect(await listAgents(dataSource, 'user-1')).toHaveLength(0)
        const rows: Array<{ deleted_at: string | null, enabled: number }> = await dataSource.query(
            'SELECT deleted_at, enabled FROM agents WHERE id = ?',
            [created.id],
        )
        expect(rows[0]?.deleted_at).toBeTruthy()
        expect(rows[0]?.enabled).toBe(0)

        await expect(rotateAgentToken(dataSource, 'user-1', created.id))
            .rejects.toMatchObject({ statusCode: 404 })
    })
})

describe('agent token 工具', () => {
    it('生成与解析 mcp_<agentId>_<secret> 格式', () => {
        const token = generateAgentToken('agent-1')
        const parsed = parseAgentToken(token)
        expect(parsed?.agentId).toBe('agent-1')
        expect(parsed?.secret.length).toBeGreaterThanOrEqual(16)

        expect(parseAgentToken('bearer token')).toBeNull()
        expect(parseAgentToken('mcp__short')).toBeNull()
        expect(parseAgentToken('mcp_agent-only')).toBeNull()
    })

    it('哈希对同一 token 稳定且不同 token 不相等', () => {
        const first = hashAgentToken('mcp_agent-1_secret-value-123456')
        const second = hashAgentToken('mcp_agent-1_secret-value-123456')
        const other = hashAgentToken('mcp_agent-1_secret-value-abcdef')
        expect(first).toBe(second)
        expect(first).not.toBe(other)
    })
})
