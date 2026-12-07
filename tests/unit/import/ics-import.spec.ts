import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { buildIcs } from '../../../server/services/export/ics'
import { buildJsonExport } from '../../../server/services/export/json'
import { importIcs, previewIcsImport } from '../../../server/services/import/ics'
import { createList, listLists } from '../../../server/services/lists'
import { createTag, setTaskTags } from '../../../server/services/tags'
import { createTask, listTasks } from '../../../server/services/tasks'

let dataSource: DataSource
let listId: string

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    listId = (await createList(dataSource, 'user-1', { name: '导入目标' })).id
})

afterEach(async () => {
    await dataSource.destroy()
})

async function countTasks(id = listId, owner = 'user-1'): Promise<number> {
    return (await listTasks(dataSource, owner, id)).length
}

describe('ICS 导入', () => {
    it('自家导出 round-trip：更新不产生重复任务', async () => {
        const tag = await createTag(dataSource, 'user-1', { name: '重要' })
        const task = await createTask(dataSource, 'user-1', listId, {
            title: '原始标题',
            notes: '备注',
            importance: 1,
            dueAt: '2026-12-09T16:00:00.000Z',
            dueTz: 'Asia/Shanghai',
        })
        await setTaskTags(dataSource, 'user-1', task.id, [tag.id])
        const ics = buildIcs(await buildJsonExport(dataSource, 'user-1'))

        const preview = await previewIcsImport(dataSource, 'user-1', ics, 'Asia/Shanghai')
        expect(preview.conflicts).toBe(1)
        expect(preview.newCount).toBe(0)
        expect(preview.tasks[0]?.conflictTaskId).toBe(task.id)

        const updated = ics.replace('SUMMARY:原始标题', 'SUMMARY:导入后的标题')
        const result = await importIcs(dataSource, 'user-1', {
            text: updated,
            timeZone: 'Asia/Shanghai',
            listId,
            strategy: 'update',
        })
        expect(result).toMatchObject({ created: 0, updated: 1, skipped: 0 })
        const tasks = await listTasks(dataSource, 'user-1', listId)
        expect(tasks).toHaveLength(1)
        expect(tasks[0]?.title).toBe('导入后的标题')
        expect(tasks[0]?.tags[0]?.name).toBe('重要')
    })

    it('外部 VTODO：解析字段、标签与重复 UID', async () => {
        const external = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'BEGIN:VTODO',
            'UID:ext-1@example.com',
            'SUMMARY:外部任务一',
            'DESCRIPTION:说明',
            'DUE;VALUE=DATE:20261211',
            'PRIORITY:1',
            'CATEGORIES:外部,工作',
            'END:VTODO',
            'BEGIN:VTODO',
            'UID:ext-1@example.com',
            'SUMMARY:重复 UID 不应重复创建',
            'END:VTODO',
            'BEGIN:VTODO',
            'UID:ext-2@example.com',
            'SUMMARY:外部任务二',
            'DUE:20261212T090000Z',
            'STATUS:COMPLETED',
            'COMPLETED:20261212T100000Z',
            'END:VTODO',
            'END:VCALENDAR',
        ].join('\r\n')

        const preview = await previewIcsImport(dataSource, 'user-1', external, 'Asia/Shanghai')
        expect(preview.tasks).toHaveLength(3)
        expect(preview.tasks[1]?.duplicateInFile).toBe(true)
        expect(preview.newCount).toBe(3)

        const result = await importIcs(dataSource, 'user-1', {
            text: external,
            timeZone: 'Asia/Shanghai',
            listId,
            strategy: 'update',
        })
        expect(result).toMatchObject({ created: 2, skipped: 1 })
        const tasks = await listTasks(dataSource, 'user-1', listId)
        expect(tasks).toHaveLength(2)
        const first = tasks.find((item) => item.title === '外部任务一')
        expect(first?.dueTz).toBe('Asia/Shanghai')
        expect(first?.importance).toBe(1)
        expect(first?.tags.map((item) => item.name).sort()).toEqual(['外部', '工作'])
        const second = tasks.find((item) => item.title === '外部任务二')
        expect(second?.status).toBe('done')
        expect(second?.completedAt).toBe('2026-12-12T10:00:00.000Z')
    })

    it('重复导入同一外部 UID 时按策略更新 / 跳过 / 新建', async () => {
        const external = [
            'BEGIN:VTODO',
            'UID:ext-stable@example.com',
            'SUMMARY:稳定任务',
            'END:VTODO',
        ].join('\n')
        await importIcs(dataSource, 'user-1', { text: external, timeZone: 'UTC', listId, strategy: 'update' })
        expect(await countTasks()).toBe(1)

        const skipped = await importIcs(dataSource, 'user-1', {
            text: external.replace('稳定任务', '改成新标题'),
            timeZone: 'UTC',
            listId,
            strategy: 'skip',
        })
        expect(skipped).toMatchObject({ skipped: 1, updated: 0, created: 0 })
        expect((await listTasks(dataSource, 'user-1', listId))[0]?.title).toBe('稳定任务')

        const updated = await importIcs(dataSource, 'user-1', {
            text: external.replace('稳定任务', '改成新标题'),
            timeZone: 'UTC',
            listId,
            strategy: 'update',
        })
        expect(updated).toMatchObject({ skipped: 0, updated: 1, created: 0 })
        expect((await listTasks(dataSource, 'user-1', listId))[0]?.title).toBe('改成新标题')

        const created = await importIcs(dataSource, 'user-1', {
            text: external.replace('稳定任务', '副本'),
            timeZone: 'UTC',
            listId,
            strategy: 'create',
        })
        expect(created).toMatchObject({ created: 1, updated: 0 })
        expect(await countTasks()).toBe(2)
    })

    it('同一外部 UID 可被不同账号各自导入', async () => {
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
        const otherList = await createList(dataSource, 'user-2', { name: '另一个账号' })
        const external = 'BEGIN:VTODO\nUID:shared-uid@example.com\nSUMMARY:共享文件任务\nEND:VTODO'
        await importIcs(dataSource, 'user-1', { text: external, timeZone: 'UTC', listId, strategy: 'update' })
        const second = await importIcs(dataSource, 'user-2', {
            text: external,
            timeZone: 'UTC',
            listId: otherList.id,
            strategy: 'update',
        })
        expect(second).toMatchObject({ created: 1, updated: 0 })
        expect(await countTasks()).toBe(1)
        expect(await countTasks(otherList.id, 'user-2')).toBe(1)
    })

    it('目标列表不存在时整体拒绝且不写入', async () => {
        const external = 'BEGIN:VTODO\nUID:ext-x\nSUMMARY:不应写入\nEND:VTODO'
        await expect(importIcs(dataSource, 'user-1', {
            text: external,
            timeZone: 'UTC',
            listId: 'missing-list',
            strategy: 'update',
        })).rejects.toMatchObject({ statusCode: 404 })
        const { lists } = await listLists(dataSource, 'user-1')
        for (const list of lists) {
            expect(await listTasks(dataSource, 'user-1', list.id)).toHaveLength(0)
        }
    })
})
