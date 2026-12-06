import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList, deleteList, listLists } from '../../../server/services/lists'
import { createTask, getTask, listTasks } from '../../../server/services/tasks'
import { batchTasks } from '../../../server/services/batch'
import { clearTrash, listTrash } from '../../../server/services/trash'
import { createTag, deleteTag, listTags } from '../../../server/services/tags'

let dataSource: DataSource
let defaultListId: string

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

describe('批量操作与回收站', () => {
    it('批量完成、取消完成与移动', async () => {
        const first = await createTask(dataSource, 'user-1', defaultListId, { title: '任务 1' })
        const second = await createTask(dataSource, 'user-1', defaultListId, { title: '任务 2' })
        await batchTasks(dataSource, 'user-1', {
            action: 'complete',
            taskIds: [first.id, second.id],
        })
        const done = await getTask(dataSource, 'user-1', first.id)
        expect(done.status).toBe('done')
        expect(done.completedAt).toBeTruthy()

        await batchTasks(dataSource, 'user-1', {
            action: 'complete',
            taskIds: [first.id],
        })
        expect((await getTask(dataSource, 'user-1', first.id)).completedAt).toBe(done.completedAt)

        const target = await createList(dataSource, 'user-1', { name: '目标列表' })
        await batchTasks(dataSource, 'user-1', {
            action: 'move',
            taskIds: [first.id, second.id],
            listId: target.id,
        })
        expect(await listTasks(dataSource, 'user-1', defaultListId)).toHaveLength(0)
        expect(await listTasks(dataSource, 'user-1', target.id)).toHaveLength(2)
    })

    it('批量增删标签幂等', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '任务' })
        const tag = await createTag(dataSource, 'user-1', { name: '批标签' })
        await batchTasks(dataSource, 'user-1', {
            action: 'addTags',
            taskIds: [task.id],
            tagIds: [tag.id],
        })
        await batchTasks(dataSource, 'user-1', {
            action: 'addTags',
            taskIds: [task.id],
            tagIds: [tag.id],
        })
        expect((await getTask(dataSource, 'user-1', task.id)).tags).toHaveLength(1)

        await batchTasks(dataSource, 'user-1', {
            action: 'removeTags',
            taskIds: [task.id],
            tagIds: [tag.id],
        })
        expect((await getTask(dataSource, 'user-1', task.id)).tags).toHaveLength(0)
    })

    it('批量删除进入回收站并可恢复', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '待删除' })
        await batchTasks(dataSource, 'user-1', { action: 'delete', taskIds: [task.id] })
        expect(await listTasks(dataSource, 'user-1', defaultListId)).toHaveLength(0)

        const trash = await listTrash(dataSource, 'user-1', 20, 0)
        expect(trash.tasks.map((item) => item.id)).toContain(task.id)
        expect(trash.totalTasks).toBe(1)
    })

    it('删除列表后列表与任务进入回收站，清空后物理删除', async () => {
        const list = await createList(dataSource, 'user-1', { name: '待删列表' })
        const task = await createTask(dataSource, 'user-1', list.id, { title: '列表内任务' })
        await deleteList(dataSource, 'user-1', list.id)

        const trash = await listTrash(dataSource, 'user-1', 20, 0)
        expect(trash.lists.map((item) => item.id)).toContain(list.id)
        expect(trash.tasks.find((item) => item.id === task.id)).toBeUndefined()

        const cleared = await clearTrash(dataSource, 'user-1')
        expect(cleared.lists).toBe(1)
        expect(cleared.tasks).toBe(1)
        const rows: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM lists WHERE id = ?',
            [list.id],
        )
        expect(rows[0]?.count).toBe(0)
        const after = await listTrash(dataSource, 'user-1', 20, 0)
        expect(after.totalTasks).toBe(0)
        expect(after.totalLists).toBe(0)
    })

    it('拒绝批量操作他人任务', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '私有' })
        await expect(batchTasks(dataSource, 'user-2', {
            action: 'complete',
            taskIds: [task.id],
        })).rejects.toMatchObject({ statusCode: 400 })
    })

    it('删除标签后回收站清空会物理删除', async () => {
        const tag = await createTag(dataSource, 'user-1', { name: '待删标签' })
        await deleteTag(dataSource, 'user-1', tag.id)
        expect(await listTags(dataSource, 'user-1')).toEqual([])
        const result = await clearTrash(dataSource, 'user-1')
        expect(result.tags).toBe(1)
    })
})
