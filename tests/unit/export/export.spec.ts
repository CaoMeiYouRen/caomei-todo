import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList, createListGroup, listLists } from '../../../server/services/lists'
import { createStep, createTask } from '../../../server/services/tasks'
import { createTag, setTaskTags } from '../../../server/services/tags'
import { buildJsonExport, importJsonPackage } from '../../../server/services/export/json'
import { buildIcs } from '../../../server/services/export/ics'
import type { ExportPackage } from '../../../shared/validation/export'

let dataSource: DataSource

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
})

afterEach(async () => {
    await dataSource.destroy()
})

async function seed(): Promise<ExportPackage> {
    await listLists(dataSource, 'user-1')
    const group = await createListGroup(dataSource, 'user-1', { name: '项目' })
    const list = await createList(dataSource, 'user-1', { name: '工作', groupId: group.id, color: '#2563eb' })
    const tag = await createTag(dataSource, 'user-1', { name: '重要' })
    const task = await createTask(dataSource, 'user-1', list.id, {
        title: '交周报, 并归档',
        notes: '第一行\n第二行',
        importance: 1,
        dueAt: '2026-12-09T16:00:00.000Z',
        dueTz: 'Asia/Shanghai',
    })
    await createStep(dataSource, 'user-1', task.id, { title: '整理数据' })
    await setTaskTags(dataSource, 'user-1', task.id, [tag.id])
    return buildJsonExport(dataSource, 'user-1')
}

describe('JSON 导出 / 导入', () => {
    it('导出包含列表、分组、任务、步骤与标签', async () => {
        const pkg = await seed()
        expect(pkg.lists).toHaveLength(2)
        expect(pkg.groups).toHaveLength(1)
        expect(pkg.tasks).toHaveLength(1)
        expect(pkg.tasks[0]?.steps).toHaveLength(1)
        expect(pkg.tasks[0]?.tags[0]?.name).toBe('重要')
        // 查看者角色只属于请求上下文，不应进入导出契约。
        expect('role' in (pkg.tasks[0] ?? {})).toBe(false)
    })

    it('替换导入后计数一致', async () => {
        const pkg = await seed()
        const result = await importJsonPackage(dataSource, 'user-1', pkg, true)
        expect(result).toEqual({ lists: 2, tasks: 1, tags: 1 })

        const restored = await buildJsonExport(dataSource, 'user-1')
        expect(restored.lists).toHaveLength(pkg.lists.length)
        expect(restored.tasks).toHaveLength(pkg.tasks.length)
        expect(restored.tasks[0]?.steps).toHaveLength(1)
        expect(restored.tasks[0]?.title).toBe(pkg.tasks[0]?.title)
    })

    it('拒绝引用不存在的列表', async () => {
        const pkg = await seed()
        pkg.tasks[0]!.listId = 'missing-list'
        await expect(importJsonPackage(dataSource, 'user-1', pkg, true))
            .rejects.toMatchObject({ statusCode: 400 })
    })
})

describe('ICS 导出', () => {
    it('生成 VTODO、全天 DUE、RRULE、标签与转义', async () => {
        const pkg = await seed()
        pkg.tasks[0]!.rrule = 'FREQ=WEEKLY'
        pkg.tasks[0]!.rruleDtstart = '2026-12-10T00:00:00.000Z'
        const ics = buildIcs(pkg)
        expect(ics).toContain('BEGIN:VCALENDAR')
        expect(ics).toContain('BEGIN:VTODO')
        expect(ics).toContain('SUMMARY:交周报\\, 并归档')
        expect(ics).toContain('DUE;VALUE=DATE:20261210')
        expect(ics).toContain('RRULE:FREQ=WEEKLY')
        expect(ics).toContain('CATEGORIES:重要')
        expect(ics.endsWith('\r\n')).toBe(true)

        const encoder = new TextEncoder()
        for (const line of ics.split('\r\n')) {
            expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
        }
    })
})
