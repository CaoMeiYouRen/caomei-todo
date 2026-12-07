import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DataSource } from 'typeorm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createAgent } from '../../../server/services/agents'
import { assignTask } from '../../../server/services/ai/assignment'
import {
    createArtifact,
    listArtifacts,
    resolveArtifactFile,
    resolveArtifactPath,
} from '../../../server/services/ai/artifacts'
import { createList } from '../../../server/services/lists'
import { createTask, deleteTask } from '../../../server/services/tasks'
import { resetEnvCache } from '../../../shared/validation/env'

let dataSource: DataSource
let artifactsDir: string
const originalEnv = {
    SESSION_SECRET: process.env.SESSION_SECRET,
    MCP_TOKEN_PEPPER: process.env.MCP_TOKEN_PEPPER,
    ARTIFACTS_DIR: process.env.ARTIFACTS_DIR,
}

beforeAll(async () => {
    artifactsDir = await mkdtemp(join(tmpdir(), 'caomei-todo-artifacts-'))
    process.env.SESSION_SECRET = 'x'.repeat(32)
    process.env.MCP_TOKEN_PEPPER = 'p'.repeat(32)
    process.env.ARTIFACTS_DIR = artifactsDir
    resetEnvCache()
})

afterAll(async () => {
    for (const [key, value] of Object.entries(originalEnv)) {
        if (value === undefined) {
            delete process.env[key]
        } else {
            process.env[key] = value
        }
    }
    resetEnvCache()
    await rm(artifactsDir, { recursive: true, force: true })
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
    agentId: string
}

async function seedAssignedTask(): Promise<Seeded> {
    const list = await createList(dataSource, 'user-1', { name: '任务' })
    const task = await createTask(dataSource, 'user-1', list.id, { title: '调研 X' })
    const agent = await createAgent(dataSource, 'user-1', { name: '助手', scopes: ['tasks:read', 'tasks:write'] })
    await assignTask(dataSource, 'user-1', task.id, { agentId: agent.id })
    return { taskId: task.id, agentId: agent.id }
}

describe('任务产出物', () => {
    it('四种 kind 均可写入并回读', async () => {
        const { taskId, agentId } = await seedAssignedTask()
        const agent = { id: agentId, ownerId: 'user-1' }

        const url = await createArtifact(dataSource, agent, taskId, {
            kind: 'url',
            label: '调研报告',
            location: 'https://example.com/report',
        })
        const summary = await createArtifact(dataSource, agent, taskId, {
            kind: 'summary',
            label: '摘要',
            location: '三条结论',
        })
        const diff = await createArtifact(dataSource, agent, taskId, {
            kind: 'diff',
            label: '改动',
            location: '- 旧\n+ 新',
        })
        const file = await createArtifact(dataSource, agent, taskId, {
            kind: 'file',
            label: '附件',
            location: 'report.txt',
        })

        expect(url.kind).toBe('url')
        expect(summary.location).toBe('三条结论')
        expect(diff.location).toContain('+ 新')
        expect(file.location).toBe('report.txt')

        const list = await listArtifacts(dataSource, 'user-1', taskId)
        expect(list.map((item) => item.kind)).toEqual(['url', 'summary', 'diff', 'file'])
    })

    it('拒绝非 http(s) URL 与越界文件路径', async () => {
        const { taskId, agentId } = await seedAssignedTask()
        const agent = { id: agentId, ownerId: 'user-1' }

        await expect(createArtifact(dataSource, agent, taskId, {
            kind: 'url',
            label: '坏链接',
            location: 'ftp://example.com/a',
        })).rejects.toMatchObject({ statusCode: 400 })

        await expect(createArtifact(dataSource, agent, taskId, {
            kind: 'file',
            label: '绝对路径',
            location: '/etc/passwd',
        })).rejects.toMatchObject({ statusCode: 400 })

        await expect(createArtifact(dataSource, agent, taskId, {
            kind: 'file',
            label: '穿越',
            location: '../secret.txt',
        })).rejects.toMatchObject({ statusCode: 400 })
    })

    it('没有进行中指派的 agent 不能写入', async () => {
        const { taskId } = await seedAssignedTask()
        const other = await createAgent(dataSource, 'user-2', { name: '他人', scopes: ['tasks:write'] })

        await expect(createArtifact(dataSource, { id: other.id, ownerId: 'user-2' }, taskId, {
            kind: 'summary',
            label: '越权',
            location: '不应该写入',
        })).rejects.toMatchObject({ statusCode: 409 })
    })

    it('跨用户不可读，软删除任务后不可再访问', async () => {
        const { taskId, agentId } = await seedAssignedTask()
        const agent = { id: agentId, ownerId: 'user-1' }
        const artifact = await createArtifact(dataSource, agent, taskId, {
            kind: 'summary',
            label: '摘要',
            location: '结论',
        })

        await expect(listArtifacts(dataSource, 'user-2', taskId))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(resolveArtifactFile(dataSource, 'user-2', taskId, artifact.id))
            .rejects.toMatchObject({ statusCode: 404 })

        await deleteTask(dataSource, 'user-1', taskId)
        await expect(listArtifacts(dataSource, 'user-1', taskId))
            .rejects.toMatchObject({ statusCode: 404 })
    })

    it('file 下载路径限制在 ARTIFACTS_DIR 且可读取', async () => {
        const { taskId, agentId } = await seedAssignedTask()
        const agent = { id: agentId, ownerId: 'user-1' }
        await writeFile(join(artifactsDir, 'report.txt'), 'hello artifact', 'utf8')

        const artifact = await createArtifact(dataSource, agent, taskId, {
            kind: 'file',
            label: '报告',
            location: 'report.txt',
        })
        const file = await resolveArtifactFile(dataSource, 'user-1', taskId, artifact.id)
        expect(file.path).toBe(resolveArtifactPath('report.txt'))
        expect(await readFile(file.path, 'utf8')).toBe('hello artifact')

        await expect(resolveArtifactFile(dataSource, 'user-1', taskId, `${artifact.id}-missing`))
            .rejects.toMatchObject({ statusCode: 404 })
    })
})
