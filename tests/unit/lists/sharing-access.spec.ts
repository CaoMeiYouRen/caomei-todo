import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { batchTasks } from '../../../server/services/batch'
import { listCalendarEvents } from '../../../server/services/calendar'
import { buildJsonExport, importJsonPackage } from '../../../server/services/export/json'
import { renderTasksMarkdown } from '../../../server/services/export/markdown'
import { createList, deleteList, listLists, restoreList, updateList } from '../../../server/services/lists'
import { createListInvite, redeemListInvite } from '../../../server/services/lists/invites'
import { ackReminderFire, createReminder, listReminders } from '../../../server/services/reminders'
import { search } from '../../../server/services/search'
import { getSmartListCounts, listSmartTasks } from '../../../server/services/smart-lists'
import { listMyDaySuggestions } from '../../../server/services/suggestions'
import { pullChanges } from '../../../server/services/sync'
import { createStep, createTask, deleteTask, getTask, listTasks, reorderTasks, restoreTask, updateStep, updateTask } from '../../../server/services/tasks'
import { listTrash } from '../../../server/services/trash'

let dataSource: DataSource

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
}

async function shareList(listId: string, role: 'editor' | 'viewer', userId: string): Promise<void> {
    const { code } = await createListInvite(dataSource, 'user-1', listId, { role })
    await redeemListInvite(dataSource, userId, code)
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seedUser('user-1')
    await seedUser('user-2')
    await seedUser('user-3')
    await seedUser('user-4')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('共享列表权限矩阵', () => {
    it('editor 可读写共享列表，viewer 只读，非成员 404', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '共享' })
        await shareList(shared.id, 'editor', 'user-2')
        await shareList(shared.id, 'viewer', 'user-3')

        const created = await createTask(dataSource, 'user-2', shared.id, { title: '编辑者建的任务' })
        expect(created.title).toBe('编辑者建的任务')

        const list = await listTasks(dataSource, 'user-3', shared.id)
        expect(list.map((task) => task.id)).toContain(created.id)
        await expect(getTask(dataSource, 'user-3', created.id)).resolves.toMatchObject({ id: created.id })

        await expect(createTask(dataSource, 'user-3', shared.id, { title: '越权' }))
            .rejects.toMatchObject({ statusCode: 403 })
        await expect(updateTask(dataSource, 'user-3', created.id, { title: '越权改' }))
            .rejects.toMatchObject({ statusCode: 403 })
        await expect(deleteTask(dataSource, 'user-3', created.id))
            .rejects.toMatchObject({ statusCode: 403 })
        await expect(createTask(dataSource, 'user-4', shared.id, { title: '非成员' }))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(getTask(dataSource, 'user-4', created.id))
            .rejects.toMatchObject({ statusCode: 404 })
    })

    it('列表元数据与删除仅 owner 可操作', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '元数据' })
        await shareList(shared.id, 'editor', 'user-2')

        await expect(updateList(dataSource, 'user-2', shared.id, { name: '改名' }))
            .rejects.toMatchObject({ statusCode: 403 })
        await expect(deleteList(dataSource, 'user-2', shared.id))
            .rejects.toMatchObject({ statusCode: 403 })

        const updated = await updateList(dataSource, 'user-1', shared.id, { name: 'owner 改名' })
        expect(updated.name).toBe('owner 改名')
    })

    it('步骤、提醒与排序沿用任务角色', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '子资源' })
        await shareList(shared.id, 'editor', 'user-2')
        await shareList(shared.id, 'viewer', 'user-3')
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '父任务' })

        const step = await createStep(dataSource, 'user-2', task.id, { title: '步骤' })
        await expect(updateStep(dataSource, 'user-2', step.id, { done: true })).resolves.toMatchObject({ done: true })
        await expect(createStep(dataSource, 'user-3', task.id, { title: '越权' }))
            .rejects.toMatchObject({ statusCode: 403 })

        const reminder = await createReminder(dataSource, 'user-2', task.id, {
            anchor: 'absolute',
            absoluteAt: new Date().toISOString(),
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        expect(reminder.taskId).toBe(task.id)
        await expect(listReminders(dataSource, 'user-3', task.id)).resolves.toHaveLength(1)
        await expect(createReminder(dataSource, 'user-3', task.id, {
            anchor: 'absolute',
            absoluteAt: new Date().toISOString(),
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })).rejects.toMatchObject({ statusCode: 403 })

        await expect(reorderTasks(dataSource, 'user-3', shared.id, [task.id]))
            .rejects.toMatchObject({ statusCode: 403 })
        await expect(reorderTasks(dataSource, 'user-2', shared.id, [task.id])).resolves.toBeUndefined()
    })

    it('共享列表出现在成员侧栏、搜索、智能清单、日历、建议与导出中', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '共享可见' })
        await shareList(shared.id, 'viewer', 'user-2')
        const task = await createTask(dataSource, 'user-1', shared.id, {
            title: '共享搜索目标',
            dueAt: '2026-12-08T09:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            importance: 1,
        })

        const lists = await listLists(dataSource, 'user-2')
        expect(lists.lists.map((item) => item.id)).toContain(shared.id)

        const found = await search(dataSource, 'user-2', '共享搜索目标', false)
        expect(found.tasks.map((item) => item.id)).toContain(task.id)

        const counts = await getSmartListCounts(dataSource, 'user-2', '2026-12-08')
        expect(counts.all).toBeGreaterThan(0)
        const smart = await listSmartTasks(dataSource, 'user-2', 'all', '2026-12-08')
        expect(smart.map((item) => item.id)).toContain(task.id)

        const calendar = await listCalendarEvents(dataSource, 'user-2', {
            from: '2026-12-08T00:00:00.000Z',
            to: '2026-12-09T00:00:00.000Z',
            tz: 'Asia/Shanghai',
        })
        expect(calendar.events.map((item) => item.taskId)).toContain(task.id)

        const suggestions = await listMyDaySuggestions(dataSource, 'user-2', '2026-12-08', 'Asia/Shanghai')
        expect(suggestions.suggestions.map((item) => item.taskId)).toContain(task.id)

        const pkg = await buildJsonExport(dataSource, 'user-2')
        expect(pkg.lists.map((item) => item.id)).not.toContain(shared.id)
        expect(pkg.tasks.map((item) => item.id)).not.toContain(task.id)

        const visiblePkg = await buildJsonExport(dataSource, 'user-2', { includeShared: true })
        expect(visiblePkg.lists.map((item) => item.id)).toContain(shared.id)

        const markdown = await renderTasksMarkdown(dataSource, 'user-2')
        expect(markdown).toContain('共享可见')
        expect(markdown).toContain('共享搜索目标')
    })

    it('viewer 不能 ack 提醒投递，editor 可以', async () => {
        const shared = await createList(dataSource, 'user-1', { name: 'ack' })
        await shareList(shared.id, 'editor', 'user-2')
        await shareList(shared.id, 'viewer', 'user-3')
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '提醒 ack' })
        await createReminder(dataSource, 'user-1', task.id, {
            anchor: 'absolute',
            absoluteAt: new Date(Date.now() + 60_000).toISOString(),
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        const fires: Array<{ id: string }> = await dataSource.query(
            'SELECT id FROM reminder_fires WHERE task_id = ? LIMIT 1',
            [task.id],
        )
        const fireId = fires[0]?.id
        expect(fireId).toBeTruthy()

        await expect(ackReminderFire(dataSource, 'user-3', fireId!)).rejects.toMatchObject({ statusCode: 404 })
        await expect(ackReminderFire(dataSource, 'user-2', fireId!)).resolves.toBeUndefined()
    })

    it('非成员访问步骤与提醒返回 404，共享列表对非 owner 隐藏分组', async () => {
        const now = new Date().toISOString()
        await dataSource.query(
            'INSERT INTO list_groups (id, owner_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)',
            ['group-1', 'user-1', '私人分组', now, now],
        )
        const shared = await createList(dataSource, 'user-1', { name: '隐藏分组', groupId: 'group-1' })
        await shareList(shared.id, 'viewer', 'user-2')
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '步骤提醒 404' })
        const step = await createStep(dataSource, 'user-1', task.id, { title: '步骤' })
        const reminder = await createReminder(dataSource, 'user-1', task.id, {
            anchor: 'absolute',
            absoluteAt: new Date(Date.now() + 60_000).toISOString(),
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })

        await expect(updateStep(dataSource, 'user-4', step.id, { done: true }))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(listReminders(dataSource, 'user-4', task.id))
            .rejects.toMatchObject({ statusCode: 404 })
        await expect(createReminder(dataSource, 'user-4', task.id, {
            anchor: 'absolute',
            absoluteAt: new Date().toISOString(),
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })).rejects.toMatchObject({ statusCode: 404 })

        const lists = await listLists(dataSource, 'user-2')
        const sharedSummary = lists.lists.find((item) => item.id === shared.id)
        expect(sharedSummary?.groupId).toBeNull()
        expect(reminder.id).toBeTruthy()
    })

    it('移动任务给旧列表成员补 delete 事件，批量更新可补齐快照', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '移动源' })
        await shareList(shared.id, 'editor', 'user-2')
        const target = await createList(dataSource, 'user-2', { name: '移动目标' })
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '移动任务' })

        await updateTask(dataSource, 'user-2', task.id, { listId: target.id })
        const ownerPull = await pullChanges(dataSource, 'user-1', 0, 100)
        const deleteChange = ownerPull.changes.find((change) => change.entityId === task.id && change.op === 'delete')
        expect(deleteChange).toBeTruthy()
        expect(ownerPull.changes.find((change) => change.entityId === task.id && change.op === 'update')).toBeUndefined()

        await batchTasks(dataSource, 'user-2', { action: 'complete', taskIds: [task.id] })
        const memberPull = await pullChanges(dataSource, 'user-2', 0, 200)
        const hydrated = memberPull.changes
            .filter((change) => change.entityId === task.id && change.op === 'update')
            .at(-1)
        expect(hydrated?.payload).toMatchObject({ id: task.id, status: 'done' })
    })

    it('非 owner 不能恢复已删除的共享列表', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '恢复权限' })
        await shareList(shared.id, 'editor', 'user-2')
        await deleteList(dataSource, 'user-1', shared.id)
        await expect(restoreList(dataSource, 'user-2', shared.id)).rejects.toMatchObject({ statusCode: 404 })
    })

    it('成员拉到的列表载荷按接收者视角重算', async () => {
        const group = 'group-list-payload'
        await dataSource.query(
            'INSERT INTO list_groups (id, owner_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)',
            [group, 'user-1', 'owner 分组', new Date().toISOString(), new Date().toISOString()],
        )
        const shared = await createList(dataSource, 'user-1', { name: '载荷列表', groupId: group })
        await shareList(shared.id, 'editor', 'user-2')
        await updateList(dataSource, 'user-1', shared.id, { name: '载荷改名' })

        const pull = await pullChanges(dataSource, 'user-2', 0, 200)
        const listChange = pull.changes
            .filter((change) => change.entity === 'list' && change.entityId === shared.id)
            .at(-1)
        expect(listChange?.payload).toMatchObject({ id: shared.id, role: 'editor', groupId: null })
    })

    it('旧导出包含他人共享列表时给出稳定错误码', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '旧包共享' })
        await shareList(shared.id, 'editor', 'user-2')
        const pkg = await buildJsonExport(dataSource, 'user-2')
        const ownerPkg = await buildJsonExport(dataSource, 'user-1')
        const foreignList = ownerPkg.lists.find((item) => item.id === shared.id)
        expect(foreignList).toBeTruthy()
        pkg.lists.push(foreignList!)
        await expect(importJsonPackage(dataSource, 'user-2', pkg, true))
            .rejects.toMatchObject({ statusCode: 409, data: { code: 'IMPORT_SHARED_LIST' } })
    })

    it('JSON 导出不含他人共享列表，replace 导入可闭环', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '导出共享' })
        await shareList(shared.id, 'editor', 'user-2')

        const pkg = await buildJsonExport(dataSource, 'user-2')
        expect(pkg.lists.map((item) => item.id)).not.toContain(shared.id)

        const result = await importJsonPackage(dataSource, 'user-2', pkg, true)
        expect(result.lists).toBe(pkg.lists.length)
        // 他人的共享列表不属于导入范围；导入后仍以成员身份可见，未被复制成本人列表。
        const lists = await listLists(dataSource, 'user-2')
        expect(lists.lists.some((item) => item.id === shared.id)).toBe(true)
    })

    it('删除与恢复任务对 editor 开放，viewer 不可恢复', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '回收站' })
        await shareList(shared.id, 'editor', 'user-2')
        await shareList(shared.id, 'viewer', 'user-3')
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '待删' })

        await deleteTask(dataSource, 'user-2', task.id)
        const trash = await listTrash(dataSource, 'user-3', 10, 0)
        expect(trash.tasks.map((item) => item.id)).toContain(task.id)

        await expect(restoreTask(dataSource, 'user-3', task.id)).rejects.toMatchObject({ statusCode: 403 })
        await expect(restoreTask(dataSource, 'user-2', task.id)).resolves.toMatchObject({ id: task.id })
    })

    it('批量操作要求每一条任务都可编辑', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '批量' })
        await shareList(shared.id, 'editor', 'user-2')
        await shareList(shared.id, 'viewer', 'user-3')
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '批量任务' })

        await expect(batchTasks(dataSource, 'user-2', { action: 'complete', taskIds: [task.id] }))
            .resolves.toEqual({ updated: 1 })
        await expect(batchTasks(dataSource, 'user-3', { action: 'complete', taskIds: [task.id] }))
            .rejects.toMatchObject({ statusCode: 400 })
    })
})

describe('共享列表增量同步', () => {
    it('成员能拉到其他成员在共享列表的变更，无关用户拉不到', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '同步共享' })
        await shareList(shared.id, 'editor', 'user-2')
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '共享同步任务' })

        const memberPull = await pullChanges(dataSource, 'user-2', 0, 100)
        expect(memberPull.changes.map((change) => change.entityId)).toContain(task.id)

        const strangerPull = await pullChanges(dataSource, 'user-4', 0, 100)
        expect(strangerPull.changes.map((change) => change.entityId)).not.toContain(task.id)
    })

    it('成员被移除后离线写入被拒绝', async () => {
        const shared = await createList(dataSource, 'user-1', { name: '移除' })
        await shareList(shared.id, 'editor', 'user-2')
        const task = await createTask(dataSource, 'user-1', shared.id, { title: '原任务' })

        await dataSource.query(
            'UPDATE list_members SET deleted_at = ? WHERE list_id = ? AND principal_id = ?',
            [new Date().toISOString(), shared.id, 'user-2'],
        )
        await expect(pullChanges(dataSource, 'user-2', 0, 100).then((page) =>
            page.changes.map((change) => change.entityId)))
            .resolves.not.toContain(task.id)
        await expect(updateTask(dataSource, 'user-2', task.id, { title: '离线改' }))
            .rejects.toMatchObject({ statusCode: 404 })
    })
})
