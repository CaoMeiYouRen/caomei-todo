import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { purgeExpiredTrash } from '../../../server/services/trash/cleanup'

let dataSource: DataSource

const OLD = '2000-01-01T00:00:00.000Z'
const RECENT = new Date().toISOString()

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['owner'])
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['list-1', 'owner', '任务', RECENT, RECENT],
    )
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('回收站保留期清理', () => {
    it('只清理超过保留期的任务 / 列表 / 分组 / 标签', async () => {
        for (const [id, deletedAt] of [['old', OLD], ['recent', RECENT]] as const) {
            await dataSource.query(
                `INSERT INTO tasks (id, list_id, title, created_at, updated_at, deleted_at)
                 VALUES (?, 'list-1', ?, ?, ?, ?)`,
                [`task-${id}`, id, RECENT, RECENT, deletedAt],
            )
        }
        await dataSource.query(
            'UPDATE lists SET deleted_at = ? WHERE id = ?',
            [OLD, 'list-1'],
        )
        await dataSource.query(
            `INSERT INTO tags (id, owner_id, name, deleted_at) VALUES ('tag-old', 'owner', '旧', ?)`,
            [OLD],
        )
        await dataSource.query(
            `INSERT INTO tags (id, owner_id, name, deleted_at) VALUES ('tag-recent', 'owner', '新', ?)`,
            [RECENT],
        )
        await dataSource.query(
            'INSERT INTO list_groups (id, owner_id, name, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)',
            ['group-old', 'owner', '旧组', RECENT, RECENT, OLD],
        )

        const preview = await purgeExpiredTrash(dataSource, new Date(), 30, { dryRun: true })
        expect(preview.dryRun).toBe(true)
        expect(preview.tasks).toBe(2)
        expect(preview.lists).toBe(1)
        expect(preview.groups).toBe(1)
        expect(preview.tags).toBe(1)
        const before: Array<{ count: number }> = await dataSource.query('SELECT COUNT(*) AS count FROM tasks')
        expect(Number(before[0]?.count ?? 0)).toBe(2)

        const result = await purgeExpiredTrash(dataSource)
        // 1 个直接过期任务 + 1 个随列表级联的任务。
        expect(result.tasks).toBe(2)
        expect(result.cascadedTasks).toBe(1)
        expect(result.lists).toBe(1)
        expect(result.groups).toBe(1)
        expect(result.tags).toBe(1)
        expect(result.steps).toBe(0)
        const recentTags: Array<{ id: string }> = await dataSource.query('SELECT id FROM tags')
        expect(recentTags.map((row) => row.id)).toEqual(['tag-recent'])
        const tasks: Array<{ id: string }> = await dataSource.query('SELECT id FROM tasks')
        expect(tasks.map((row) => row.id)).toEqual([])
    })

    it('非法保留期回落 30 天，空值不会清空历史', async () => {
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, created_at, updated_at, deleted_at)
             VALUES ('task-1', 'list-1', '任务', ?, ?, ?)`,
            [RECENT, RECENT, OLD],
        )
        const previous = process.env.TRASH_RETENTION_DAYS
        process.env.TRASH_RETENTION_DAYS = '0'
        try {
            const result = await purgeExpiredTrash(dataSource)
            expect(result.retentionDays).toBe(30)
            expect(result.tasks).toBe(1)
        } finally {
            if (previous === undefined) {
                delete process.env.TRASH_RETENTION_DAYS
            } else {
                process.env.TRASH_RETENTION_DAYS = previous
            }
        }
    })

    it('保留期可配置，未过期数据不动', async () => {
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, created_at, updated_at, deleted_at)
             VALUES ('task-1', 'list-1', '任务', ?, ?, ?)`,
            [RECENT, RECENT, new Date(Date.now() - 2 * 24 * 3_600_000).toISOString()],
        )
        const result = await purgeExpiredTrash(dataSource, new Date(), 3)
        expect(result.tasks).toBe(0)
        const rows: Array<{ count: number }> = await dataSource.query('SELECT COUNT(*) AS count FROM tasks')
        expect(Number(rows[0]?.count ?? 0)).toBe(1)
    })
})
