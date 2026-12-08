import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { CreateListSharingSchema1798500000000 } from '../../../server/database/migrations/create-list-sharing-schema'

const tempDirs: string[] = []

async function createTempDatabase(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'caomei-todo-migrations-'))
    tempDirs.push(dir)
    return join(dir, 'test.sqlite')
}

afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map(async (dir) => {
        await rm(dir, { recursive: true, force: true })
    }))
})

describe('createDataSource 迁移', () => {
    it('空库冷启动创建领域表，重复运行不重复迁移', async () => {
        const database = await createTempDatabase()
        const first = createDataSource(`sqlite://${database}`)
        await first.initialize()
        await first.runMigrations()

        const tables = (await first.query('SELECT name FROM sqlite_master WHERE type = \'table\''))
            .map((row: { name: string }) => row.name)
        for (const table of ['list_groups', 'lists', 'list_members', 'list_invites', 'tasks', 'task_steps', 'tags', 'task_tags', 'task_occurrences', 'reminders', 'reminder_fires', 'push_subscriptions', 'notification_channels', 'reminder_test_logs', 'agents', 'task_assignments', 'ai_runs', 'task_artifacts', 'attachments', 'mcp_requests', 'audit_log']) {
            expect(tables).toContain(table)
        }
        const firstRuns = await first.query('SELECT name FROM migrations ORDER BY id')
        const channelIndexes = (await first.query('PRAGMA index_list(\'notification_channels\')'))
            .map((row: { name: string }) => row.name)
        expect(channelIndexes).toContain('idx_channels_user')
        await first.destroy()

        const second = createDataSource(`sqlite://${database}`)
        await second.initialize()
        await second.runMigrations()
        const secondRuns = await second.query('SELECT name FROM migrations ORDER BY id')
        await second.destroy()

        expect(secondRuns).toEqual(firstRuns)
    })

    it('旧库升级：待执行迁移回填历史列表 owner，重复执行不新增', async () => {
        const database = await createTempDatabase()
        const dataSource = createDataSource(`sqlite://${database}`)
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()

        // 模拟“旧库”：共享表尚不存在，迁移记录缺失，但已有历史列表。
        await dataSource.query('DROP TABLE "list_invites"')
        await dataSource.query('DROP TABLE "list_members"')
        await dataSource.query('DELETE FROM migrations WHERE name = ?', ['CreateListSharingSchema1798500000000'])
        const now = new Date().toISOString()
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
        await dataSource.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-legacy', 'user-1', '历史列表', now, now],
        )

        await dataSource.runMigrations()
        const members: Array<{ role: string }> = await dataSource.query(
            'SELECT role FROM list_members WHERE list_id = ? AND principal_type = ? AND principal_id = ?',
            ['list-legacy', 'user', 'user-1'],
        )
        expect(members).toHaveLength(1)
        expect(members[0]?.role).toBe('owner')

        await dataSource.runMigrations()
        const again: Array<{ role: string }> = await dataSource.query(
            'SELECT role FROM list_members WHERE list_id = ?',
            ['list-legacy'],
        )
        expect(again).toHaveLength(1)
        await dataSource.destroy()
    })

    it('共享迁移 down 后重建仍能回填 owner', async () => {
        const database = await createTempDatabase()
        const dataSource = createDataSource(`sqlite://${database}`)
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()

        const now = new Date().toISOString()
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
        await dataSource.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-legacy', 'user-1', '历史列表', now, now],
        )

        const runner = dataSource.createQueryRunner()
        await runner.connect()
        const migration = new CreateListSharingSchema1798500000000()
        await migration.down(runner)
        const tablesAfterDown = (await runner.query('SELECT name FROM sqlite_master WHERE type = \'table\''))
            .map((row: { name: string }) => row.name)
        expect(tablesAfterDown).not.toContain('list_members')
        expect(tablesAfterDown).not.toContain('list_invites')

        await migration.up(runner)
        const members: Array<{ role: string }> = await runner.query(
            'SELECT role FROM list_members WHERE list_id = ?',
            ['list-legacy'],
        )
        expect(members[0]?.role).toBe('owner')
        await runner.release()
        await dataSource.destroy()
    })

    it('agents 表 token_hash 唯一并提供 owner 索引', async () => {
        const database = await createTempDatabase()
        const dataSource = createDataSource(`sqlite://${database}`)
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()

        const now = new Date().toISOString()
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
        await dataSource.query(
            `INSERT INTO agents (id, owner_id, name, token_hash, scopes, monthly_budget_usd, enabled, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)`,
            ['agent-1', 'user-1', '调研助手', 'hash-1', '["tasks:read"]', now, now],
        )

        await expect(dataSource.query(
            `INSERT INTO agents (id, owner_id, name, token_hash, scopes, enabled, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
            ['agent-2', 'user-1', '重复 token', 'hash-1', '[]', now, now],
        )).rejects.toThrow()

        const indexes = (await dataSource.query('PRAGMA index_list(\'agents\')'))
            .map((row: { name: string }) => row.name)
        expect(indexes).toContain('uq_agents_token_hash')
        expect(indexes).toContain('idx_agents_owner')

        await dataSource.destroy()
    })

    it('foreign_keys 生效，非法 list 引用被拒绝', async () => {
        const database = await createTempDatabase()
        const dataSource = createDataSource(`sqlite://${database}`)
        await dataSource.initialize()
        await dataSource.runMigrations()

        const now = new Date().toISOString()
        await expect(dataSource.query(
            'INSERT INTO tasks (id, list_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['task-1', 'missing-list', '非法任务', now, now],
        )).rejects.toThrow()

        await dataSource.destroy()
    })

    it('reminder_fires 唯一约束阻止同一提醒同一 occurrence 同一通道重复', async () => {
        const database = await createTempDatabase()
        const dataSource = createDataSource(`sqlite://${database}`)
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()

        const now = new Date().toISOString()
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
        await dataSource.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-1', 'user-1', '任务', now, now],
        )
        await dataSource.query(
            'INSERT INTO tasks (id, list_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['task-1', 'list-1', '带提醒的任务', now, now],
        )
        await dataSource.query(
            `INSERT INTO reminders (id, task_id, anchor, offset_seconds, channels, created_at, updated_at)
             VALUES (?, ?, 'due', -900, '["webpush"]', ?, ?)`,
            ['reminder-1', 'task-1', now, now],
        )

        await dataSource.query(
            'INSERT INTO reminder_fires (id, reminder_id, task_id, channel, fire_at) VALUES (?, ?, ?, ?, ?)',
            ['fire-1', 'reminder-1', 'task-1', 'webpush', now],
        )
        const rows: Array<{ occurrence_at: string }> = await dataSource.query(
            'SELECT occurrence_at FROM reminder_fires WHERE id = ?',
            ['fire-1'],
        )
        expect(rows[0]?.occurrence_at).toBe('')

        await expect(dataSource.query(
            'INSERT INTO reminder_fires (id, reminder_id, task_id, channel, fire_at) VALUES (?, ?, ?, ?, ?)',
            ['fire-2', 'reminder-1', 'task-1', 'webpush', now],
        )).rejects.toThrow()

        await dataSource.destroy()
    })
})
