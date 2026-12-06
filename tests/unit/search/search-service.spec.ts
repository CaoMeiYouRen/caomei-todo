import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList, listLists } from '../../../server/services/lists'
import { createStep, createTask, updateTask } from '../../../server/services/tasks'
import { search } from '../../../server/services/search'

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

async function seedTag(taskId: string, name: string): Promise<void> {
    const tagId = `tag-${name}`
    await dataSource.query(
        'INSERT INTO tags (id, owner_id, name, color) VALUES (?, ?, ?, NULL)',
        [tagId, 'user-1', name],
    )
    await dataSource.query(
        'INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)',
        [taskId, tagId],
    )
}

describe('搜索', () => {
    it('命中标题、备注、步骤、标签与列表名', async () => {
        const project = await createList(dataSource, 'user-1', { name: '草莓项目' })
        const notesTask = await createTask(dataSource, 'user-1', defaultListId, {
            title: '整理资料',
            notes: '包含草莓味的备注',
        })
        const stepTask = await createTask(dataSource, 'user-1', defaultListId, { title: '带步骤的任务' })
        await createStep(dataSource, 'user-1', stepTask.id, { title: '检查草莓图标' })
        const tagTask = await createTask(dataSource, 'user-1', project.id, { title: '标签任务' })
        await seedTag(tagTask.id, '草莓标签')

        const result = await search(dataSource, 'user-1', '草莓', false)
        expect(result.tasks.map((task) => task.id).sort()).toEqual(
            [notesTask.id, stepTask.id, tagTask.id].sort(),
        )
        expect(result.lists.map((list) => list.id)).toContain(project.id)
    })

    it('默认排除已完成，可显式包含', async () => {
        const done = await createTask(dataSource, 'user-1', defaultListId, { title: '已完成周报' })
        await updateTask(dataSource, 'user-1', done.id, { status: 'done' })
        await createTask(dataSource, 'user-1', defaultListId, { title: '未完成周报' })

        const active = await search(dataSource, 'user-1', '周报', false)
        expect(active.tasks).toHaveLength(1)
        expect(active.tasks[0]?.title).toBe('未完成周报')

        const all = await search(dataSource, 'user-1', '周报', true)
        expect(all.tasks).toHaveLength(2)
    })

    it('空查询与通配符按字面处理', async () => {
        await createTask(dataSource, 'user-1', defaultListId, { title: '普通任务' })
        expect(await search(dataSource, 'user-1', '  ', false)).toEqual({ tasks: [], lists: [] })
        const wildcard = await search(dataSource, 'user-1', '%', false)
        expect(wildcard.tasks).toHaveLength(0)
    })

    it('按 owner 隔离', async () => {
        await createTask(dataSource, 'user-1', defaultListId, { title: '私有任务' })
        const result = await search(dataSource, 'user-2', '私有', true)
        expect(result.tasks).toHaveLength(0)
        expect(result.lists).toHaveLength(0)
    })
})
