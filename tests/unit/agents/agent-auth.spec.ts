import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent, deleteAgent, updateAgent } from '../../../server/services/agents'
import { generateAgentToken } from '../../../server/services/agents/token'
import {
    assertAgentScope,
    authenticateAgentToken,
    checkAgentRateLimit,
    parseBearerToken,
    resetAgentRateLimit,
} from '../../../server/utils/agent-auth'
import { resetEnvCache } from '../../../shared/validation/env'

let dataSource: DataSource
const originalEnv = {
    SESSION_SECRET: process.env.SESSION_SECRET,
    MCP_TOKEN_PEPPER: process.env.MCP_TOKEN_PEPPER,
    AGENT_RATE_LIMIT_PER_MINUTE: process.env.AGENT_RATE_LIMIT_PER_MINUTE,
}

beforeAll(() => {
    process.env.SESSION_SECRET = 'x'.repeat(32)
    process.env.MCP_TOKEN_PEPPER = 'p'.repeat(32)
    process.env.AGENT_RATE_LIMIT_PER_MINUTE = '5'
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
    resetAgentRateLimit()
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
})

describe('Bearer token 解析', () => {
    it('接受 Bearer 前缀并忽略大小写与空白', () => {
        expect(parseBearerToken('Bearer abc')).toBe('abc')
        expect(parseBearerToken('bearer   abc  ')).toBe('abc')
        expect(parseBearerToken('Bearer')).toBeNull()
        expect(parseBearerToken('Basic abc')).toBeNull()
        expect(parseBearerToken(undefined)).toBeNull()
    })
})

describe('agent 鉴权', () => {
    it('有效 token 返回 principal 并更新 last_used_at', async () => {
        const created = await createAgent(dataSource, 'user-1', {
            name: '读取助手',
            scopes: ['tasks:read'],
        })

        const agent = await authenticateAgentToken(dataSource, created.token, Date.parse('2026-12-07T10:00:00.000Z'))
        expect(agent).toEqual({
            id: created.id,
            ownerId: 'user-1',
            name: '读取助手',
            scopes: ['tasks:read'],
        })

        const rows: Array<{ last_used_at: string | null }> = await dataSource.query(
            'SELECT last_used_at FROM agents WHERE id = ?',
            [created.id],
        )
        expect(rows[0]?.last_used_at).toBe('2026-12-07T10:00:00.000Z')
    })

    it('缺失、格式错误、未知、错误密钥、禁用与删除统一 401', async () => {
        const created = await createAgent(dataSource, 'user-1', { name: '鉴权', scopes: ['tasks:read'] })
        const unknownId = generateAgentToken('00000000-0000-7000-8000-000000000000')
        const wrongSecret = `mcp_${created.id}_${'z'.repeat(32)}`

        const cases: Array<string | null> = [
            null,
            'not-a-token',
            unknownId,
            wrongSecret,
        ]
        for (const token of cases) {
            await expect(authenticateAgentToken(dataSource, token))
                .rejects.toMatchObject({ statusCode: 401, statusMessage: '无效的 agent token' })
        }

        await updateAgent(dataSource, 'user-1', created.id, { enabled: false })
        await expect(authenticateAgentToken(dataSource, created.token))
            .rejects.toMatchObject({ statusCode: 401 })

        await updateAgent(dataSource, 'user-1', created.id, { enabled: true })
        await deleteAgent(dataSource, 'user-1', created.id)
        await expect(authenticateAgentToken(dataSource, created.token))
            .rejects.toMatchObject({ statusCode: 401 })
    })

    it('scope 不足返回 403，具备时通过', async () => {
        const created = await createAgent(dataSource, 'user-1', { name: '只读', scopes: ['tasks:read'] })
        const agent = await authenticateAgentToken(dataSource, created.token)

        expect(() => assertAgentScope(agent, 'tasks:read')).not.toThrow()
        expect(() => assertAgentScope(agent, 'tasks:write'))
            .toThrowError(expect.objectContaining({ statusCode: 403 }))
    })

    it('超过每分钟限额返回 429', () => {
        for (let index = 0; index < 5; index += 1) {
            expect(() => checkAgentRateLimit('agent-1')).not.toThrow()
        }
        expect(() => checkAgentRateLimit('agent-1'))
            .toThrowError(expect.objectContaining({ statusCode: 429 }))
        expect(() => checkAgentRateLimit('agent-2')).not.toThrow()
    })
})
