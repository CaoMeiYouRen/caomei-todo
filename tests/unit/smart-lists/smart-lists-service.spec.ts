import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList, listLists } from '../../../server/services/lists'
import { createTask, deleteTask, updateTask } from '../../../server/services/tasks'
import { getSmartListCounts, listSmartTasks } from '../../../server/services/smart-lists'

let dataSource: DataSource
let defaultListId: string

const TODAY = '2026-12-06'
const TOMORROW = '2026-12-07'

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
    const lists = await listLists(dataSource, 'user-1')
    defaultListId = lists.lists[0]!.id
})

afterEach(async () => {
    await dataSource.destroy()
})

async function seed(): Promise<{ importantTask: string, doneTask: string, cancelledTask: string }> {
    const second = await createList(dataSource, 'user-1', { name: '第二列表' })
    const important = await createTask(dataSource, 'user-1', defaultListId, {
        title: '今天重要',
        importance: 1,
        myDayOn: TODAY,
        dueAt: `${TODAY}T00:00:00.000Z`,
        dueTz: 'Asia/Shanghai',
    })
    const done = await createTask(dataSource, 'user-1', defaultListId, {
        title: '已完成',
        importance: 1,
        dueAt: `${TOMORROW}T00:00:00.000Z`,
        dueTz: 'Asia/Shanghai',
    })
    await updateTask(dataSource, 'user-1', done.id, { status: 'done' })
    const cancelled = await createTask(dataSource, 'user-1', defaultListId, { title: '已取消' })
    await updateTask(dataSource, 'user-1', cancelled.id, { status: 'cancelled' })
    await createTask(dataSource, 'user-1', second.id, { title: '第二列表任务' })
    await createTask(dataSource, 'user-1', second.id, { title: '重要无日期', importance: 1 })
    return { importantTask: important.id, doneTask: done.id, cancelledTask: cancelled.id }
}

describe('智能清单', () => {
    it('计数只统计未完成项', async () => {
        await seed()
        const counts = await getSmartListCounts(dataSource, 'user-1', TODAY)
        expect(counts.myDay).toBe(1)
        expect(counts.important).toBe(2)
        expect(counts.planned).toBe(1)
        expect(counts.all).toBe(3)
        expect(counts.completed).toBe(2)
    })

    it('我的一天按日期返回并保留完成项', async () => {
        await seed()
        const tasks = await listSmartTasks(dataSource, 'user-1', 'my-day', TODAY)
        expect(tasks).toHaveLength(1)
        expect(tasks[0]?.title).toBe('今天重要')
        expect(tasks[0]?.listName).toBe('任务')
    })

    it('重要包含已完成项，已计划按到期排序', async () => {
        await seed()
        const important = await listSmartTasks(dataSource, 'user-1', 'important', TODAY)
        // 顶部添加为默认：最近创建的任务 sort_order 更小，排在前面。
        expect(important.map((task) => task.title)).toEqual(['已完成', '重要无日期', '今天重要'])

        const planned = await listSmartTasks(dataSource, 'user-1', 'planned', TODAY)
        expect(planned.map((task) => task.title)).toEqual(['今天重要', '已完成'])
    })

    it('全部与已完成视图', async () => {
        await seed()
        const all = await listSmartTasks(dataSource, 'user-1', 'all', TODAY)
        expect(all).toHaveLength(5)
        expect(all[0]?.listName).toBe('任务')

        const completed = await listSmartTasks(dataSource, 'user-1', 'completed', TODAY)
        expect(completed.map((task) => task.title).sort()).toEqual(['已取消', '已完成'])
    })

    it('排除软删除任务并按 owner 隔离', async () => {
        const { importantTask } = await seed()
        await deleteTask(dataSource, 'user-1', importantTask)
        const all = await listSmartTasks(dataSource, 'user-1', 'all', TODAY)
        expect(all.map((task) => task.title)).not.toContain('今天重要')

        expect(await listSmartTasks(dataSource, 'user-2', 'all', TODAY)).toEqual([])
        const counts = await getSmartListCounts(dataSource, 'user-2', TODAY)
        expect(counts.all).toBe(0)
    })
})
