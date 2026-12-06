import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { listLists } from '../../../server/services/lists'
import { createTask, getTask } from '../../../server/services/tasks'
import { createTag, deleteTag, listTags, setTaskTags, updateTag } from '../../../server/services/tags'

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

describe('标签服务', () => {
    it('创建同名标签幂等，支持改名与冲突检测', async () => {
        const tag = await createTag(dataSource, 'user-1', { name: '工作', color: '#2563eb' })
        const again = await createTag(dataSource, 'user-1', { name: '工作' })
        expect(again.id).toBe(tag.id)

        const renamed = await updateTag(dataSource, 'user-1', tag.id, { name: '工作 2' })
        expect(renamed.name).toBe('工作 2')

        const other = await createTag(dataSource, 'user-1', { name: '生活' })
        await expect(updateTag(dataSource, 'user-1', other.id, { name: '工作 2' }))
            .rejects.toMatchObject({ statusCode: 409 })
    })

    it('软删除标签后隐藏，重建同名标签恢复历史关联', async () => {
        const tag = await createTag(dataSource, 'user-1', { name: '重要标签' })
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '带标签任务' })
        await setTaskTags(dataSource, 'user-1', task.id, [tag.id])

        expect((await getTask(dataSource, 'user-1', task.id)).tags.map((item) => item.name))
            .toEqual(['重要标签'])

        await deleteTag(dataSource, 'user-1', tag.id)
        expect(await listTags(dataSource, 'user-1')).toEqual([])
        expect((await getTask(dataSource, 'user-1', task.id)).tags).toEqual([])

        const restored = await createTag(dataSource, 'user-1', { name: '重要标签' })
        expect(restored.id).toBe(tag.id)
        expect((await getTask(dataSource, 'user-1', task.id)).tags.map((item) => item.name))
            .toEqual(['重要标签'])
    })

    it('拒绝绑定他人标签，任务标签整体替换', async () => {
        const mine = await createTag(dataSource, 'user-1', { name: '我的标签' })
        const other = await createTag(dataSource, 'user-2', { name: '对方标签' })
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '任务' })

        await expect(setTaskTags(dataSource, 'user-1', task.id, [other.id]))
            .rejects.toMatchObject({ statusCode: 400 })

        await setTaskTags(dataSource, 'user-1', task.id, [mine.id])
        const second = await createTag(dataSource, 'user-1', { name: '第二标签' })
        await setTaskTags(dataSource, 'user-1', task.id, [second.id])
        expect((await getTask(dataSource, 'user-1', task.id)).tags.map((item) => item.id))
            .toEqual([second.id])
    })

    it('标签计数只统计未删除任务', async () => {
        const tag = await createTag(dataSource, 'user-1', { name: '计数' })
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '任务' })
        await setTaskTags(dataSource, 'user-1', task.id, [tag.id])
        expect((await listTags(dataSource, 'user-1'))[0]?.taskCount).toBe(1)
    })

    it('按 owner 隔离列表', async () => {
        await createTag(dataSource, 'user-1', { name: '私有' })
        expect(await listTags(dataSource, 'user-2')).toEqual([])
    })
})
