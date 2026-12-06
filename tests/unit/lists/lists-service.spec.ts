import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import {
    createList,
    createListGroup,
    deleteList,
    deleteListGroup,
    getList,
    listLists,
    restoreList,
    updateList,
    updateListGroup,
} from '../../../server/services/lists'

let dataSource: DataSource

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
}

async function seedTask(listId: string, status: string): Promise<void> {
    const now = new Date().toISOString()
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, status, importance, sort_order, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 0, 0, ?, ?)`,
        [`task-${Math.random().toString(36).slice(2)}`, listId, '任务', status, now, now],
    )
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seedUser('user-1')
    await seedUser('user-2')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('列表服务', () => {
    it('首次访问创建一次默认列表，清空后不再重建', async () => {
        const first = await listLists(dataSource, 'user-1')
        expect(first.lists).toHaveLength(1)
        expect(first.lists[0]?.name).toBe('任务')

        const second = await listLists(dataSource, 'user-1')
        expect(second.lists).toHaveLength(1)

        await deleteList(dataSource, 'user-1', first.lists[0]!.id)
        const third = await listLists(dataSource, 'user-1')
        expect(third.lists).toHaveLength(0)
    })

    it('按 owner 隔离，默认列表各建各的', async () => {
        const mine = await listLists(dataSource, 'user-1')
        const other = await listLists(dataSource, 'user-2')
        expect(mine.lists).toHaveLength(1)
        expect(other.lists).toHaveLength(1)
        expect(mine.lists[0]?.id).not.toBe(other.lists[0]?.id)
    })

    it('创建、更新、软删除与恢复列表', async () => {
        const created = await createList(dataSource, 'user-1', { name: '工作', color: '#2563eb', icon: '💼' })
        expect(created.name).toBe('工作')
        expect(created.color).toBe('#2563eb')

        const updated = await updateList(dataSource, 'user-1', created.id, { name: '工作 2', sortOrder: 2048 })
        expect(updated.name).toBe('工作 2')
        expect(updated.sortOrder).toBe(2048)
        expect(updated.version).toBe(1)

        await deleteList(dataSource, 'user-1', created.id)
        const afterDelete = await listLists(dataSource, 'user-1')
        expect(afterDelete.lists.map((item) => item.id)).not.toContain(created.id)

        const restored = await restoreList(dataSource, 'user-1', created.id)
        expect(restored.id).toBe(created.id)
        expect(restored.name).toBe('工作 2')
    })

    it('拒绝把列表移到他人分组', async () => {
        const group = await createListGroup(dataSource, 'user-2', { name: '对方分组' })
        await expect(createList(dataSource, 'user-1', { name: '越权', groupId: group.id }))
            .rejects.toMatchObject({ statusCode: 400 })
    })

    it('分组删除后列表回到未分组区', async () => {
        const group = await createListGroup(dataSource, 'user-1', { name: '项目' })
        const list = await createList(dataSource, 'user-1', { name: '项目 A', groupId: group.id })
        expect(list.groupId).toBe(group.id)

        const renamed = await updateListGroup(dataSource, 'user-1', group.id, { name: '项目组' })
        expect(renamed.name).toBe('项目组')

        await deleteListGroup(dataSource, 'user-1', group.id)
        const snapshot = await listLists(dataSource, 'user-1')
        expect(snapshot.groups).toHaveLength(0)
        const moved = snapshot.lists.find((item) => item.id === list.id)
        expect(moved?.groupId).toBeNull()
    })

    it('列表计数区分总数与未完成数', async () => {
        const created = await createList(dataSource, 'user-1', { name: '计数' })
        await seedTask(created.id, 'todo')
        await seedTask(created.id, 'done')
        const list = await getList(dataSource, 'user-1', created.id)
        expect(list.totalTasks).toBe(2)
        expect(list.incompleteTasks).toBe(1)
    })
})
