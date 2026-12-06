import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { renderTasksMarkdown, writeTasksMarkdown } from '../../../server/services/export/markdown'

let dataSource: DataSource
const tempDirs: string[] = []

async function createTempFile(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'caomei-todo-markdown-'))
    tempDirs.push(dir)
    return join(dir, 'tasks.md')
}

function localLabel(value: string): string {
    const date = new Date(value)
    const pad = (part: number): string => String(part).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function seed(): Promise<void> {
    const now = '2026-12-06T00:00:00.000Z'
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        ['list-1', 'user-1', '工作', 1024, now, now],
    )
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        ['list-2', 'user-1', '生活', 2048, now, now],
    )
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, status, due_at, notes, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['task-1', 'list-1', '*重要* 任务', 'todo', '2026-12-07T09:00:00.000Z', '第一行\n第二行', 1024, now, now],
    )
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, status, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ['task-2', 'list-1', '已完成任务', 'done', 2048, now, now],
    )
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seed()
})

afterEach(async () => {
    await dataSource.destroy()
    await Promise.all(tempDirs.splice(0).map(async (dir) => {
        await rm(dir, { recursive: true, force: true })
    }))
})

describe('Markdown 镜像', () => {
    it('按列表与任务稳定生成，并转义特殊字符', async () => {
        const content = await renderTasksMarkdown(dataSource, 'user-1', new Date(2026, 11, 6, 12))
        expect(content).toContain('## 工作')
        expect(content).toContain('## 生活')
        expect(content).toContain('- [ ] \\*重要\\* 任务')
        expect(content).toContain('- [x] 已完成任务')
        expect(content).toContain(`  - 到期：${localLabel('2026-12-07T09:00:00.000Z')}`)
        expect(content).toContain('  - 备注：第一行 第二行')
        expect(content).toContain('> 暂无任务')
    })

    it('同样数据与日期生成相同内容', async () => {
        const first = await renderTasksMarkdown(dataSource, 'user-1', new Date(2026, 11, 6, 12))
        const second = await renderTasksMarkdown(dataSource, 'user-1', new Date(2026, 11, 6, 23))
        expect(first).toBe(second)
    })

    it('同一天只写一次，次日重新写入', async () => {
        const file = await createTempFile()
        const first = await writeTasksMarkdown(dataSource, 'user-1', file, new Date(2026, 11, 6, 12))
        expect(first.written).toBe(true)
        expect(await readFile(file, 'utf8')).toContain('> 生成日期：2026-12-06')
        const second = await writeTasksMarkdown(dataSource, 'user-1', file, new Date(2026, 11, 6, 23))
        expect(second.written).toBe(false)
        const third = await writeTasksMarkdown(dataSource, 'user-1', file, new Date(2026, 11, 7, 1))
        expect(third.written).toBe(true)
        expect(await readFile(file, 'utf8')).toContain('> 生成日期：2026-12-07')
    })
})
