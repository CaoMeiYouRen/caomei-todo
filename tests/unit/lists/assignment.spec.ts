import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { batchTasks } from '../../../server/services/batch'
import { createList } from '../../../server/services/lists'
import { createListInvite, redeemListInvite } from '../../../server/services/lists/invites'
import { removeListMember } from '../../../server/services/lists/members'
import { resolveReminderReceiver } from '../../../server/services/reminders'
import { getSmartListCounts, listSmartTasks } from '../../../server/services/smart-lists'
import { createTask, getTask, setTaskAssignee, updateTask } from '../../../server/services/tasks'
import { buildJsonExport, importJsonPackage } from '../../../server/services/export/json'

let dataSource: DataSource

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
}

async function share(listId: string, role: 'editor' | 'viewer', userId: string): Promise<void> {
    const { code } = await createListInvite(dataSource, 'owner', listId, { role })
    await redeemListInvite(dataSource, userId, code)
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seedUser('owner')
    await seedUser('editor')
    await seedUser('viewer')
    await seedUser('outsider')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('共享指派', () => {
    it('editor 可指派给成员，非成员被拒绝，viewer 不能指派', async () => {
        const list = await createList(dataSource, 'owner', { name: '指派' })
        await share(list.id, 'editor', 'editor')
        await share(list.id, 'viewer', 'viewer')
        const task = await createTask(dataSource, 'owner', list.id, { title: '指派任务' })

        const assigned = await setTaskAssignee(dataSource, 'editor', task.id, 'viewer')
        expect(assigned.assigneeType).toBe('user')
        expect(assigned.assigneeId).toBe('viewer')
        expect((await getTask(dataSource, 'viewer', task.id)).assigneeId).toBe('viewer')

        await expect(setTaskAssignee(dataSource, 'editor', task.id, 'outsider'))
            .rejects.toMatchObject({ statusCode: 400 })
        await expect(setTaskAssignee(dataSource, 'viewer', task.id, 'editor'))
            .rejects.toMatchObject({ statusCode: 403 })

        const cleared = await setTaskAssignee(dataSource, 'editor', task.id, null)
        expect(cleared.assigneeType).toBeNull()
        expect(cleared.assigneeId).toBeNull()
    })

    it('分配给我智能清单只返回指派给自己的任务', async () => {
        const list = await createList(dataSource, 'owner', { name: '智能' })
        await share(list.id, 'editor', 'editor')
        const task = await createTask(dataSource, 'owner', list.id, { title: '给我的任务' })
        await setTaskAssignee(dataSource, 'editor', task.id, 'editor')

        const mine = await listSmartTasks(dataSource, 'editor', 'assigned', '2026-12-08')
        expect(mine.map((item) => item.id)).toContain(task.id)
        const ownerView = await listSmartTasks(dataSource, 'owner', 'assigned', '2026-12-08')
        expect(ownerView.map((item) => item.id)).not.toContain(task.id)
        const counts = await getSmartListCounts(dataSource, 'editor', '2026-12-08')
        expect(counts.assigned).toBe(1)
    })

    it('移动任务到其他列表会清除指派', async () => {
        const list = await createList(dataSource, 'owner', { name: '源' })
        await share(list.id, 'editor', 'editor')
        const target = await createList(dataSource, 'editor', { name: '目标' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '移动指派' })
        await setTaskAssignee(dataSource, 'editor', task.id, 'editor')

        const moved = await updateTask(dataSource, 'editor', task.id, { listId: target.id })
        expect(moved.listId).toBe(target.id)
        expect(moved.assigneeId).toBeNull()
    })

    it('批量移动同样清除指派', async () => {
        const list = await createList(dataSource, 'owner', { name: '批量源' })
        await share(list.id, 'editor', 'editor')
        const target = await createList(dataSource, 'editor', { name: '批量目标' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '批量移动' })
        await setTaskAssignee(dataSource, 'editor', task.id, 'editor')

        await batchTasks(dataSource, 'editor', { action: 'move', taskIds: [task.id], listId: target.id })
        const moved = await getTask(dataSource, 'editor', task.id)
        expect(moved.assigneeId).toBeNull()
    })

    it('移动 agent 指派任务保留 agent 与状态，且不能改为人类指派', async () => {
        const list = await createList(dataSource, 'owner', { name: 'agent 源' })
        const target = await createList(dataSource, 'owner', { name: 'agent 目标' })
        const task = await createTask(dataSource, 'owner', list.id, { title: 'agent 任务' })
        await dataSource.query(
            `UPDATE tasks SET assignee_type = 'agent', assignee_id = 'agent-1', status = 'blocked_on_agent'
             WHERE id = ?`,
            [task.id],
        )

        const moved = await updateTask(dataSource, 'owner', task.id, { listId: target.id })
        expect(moved.listId).toBe(target.id)
        expect(moved.assigneeType).toBe('agent')
        expect(moved.assigneeId).toBe('agent-1')
        expect(moved.status).toBe('blocked_on_agent')

        await expect(setTaskAssignee(dataSource, 'owner', task.id, 'owner'))
            .rejects.toMatchObject({ statusCode: 400 })
    })

    it('批量移动保留 agent 指派', async () => {
        const list = await createList(dataSource, 'owner', { name: 'agent 批量源' })
        const target = await createList(dataSource, 'owner', { name: 'agent 批量目标' })
        const task = await createTask(dataSource, 'owner', list.id, { title: 'agent 批量' })
        await dataSource.query(
            `UPDATE tasks SET assignee_type = 'agent', assignee_id = 'agent-1', status = 'blocked_on_agent'
             WHERE id = ?`,
            [task.id],
        )

        await batchTasks(dataSource, 'owner', { action: 'move', taskIds: [task.id], listId: target.id })
        const moved = await getTask(dataSource, 'owner', task.id)
        expect(moved.assigneeType).toBe('agent')
        expect(moved.assigneeId).toBe('agent-1')
    })

    it('JSON 导出导入保留人类指派', async () => {
        const list = await createList(dataSource, 'owner', { name: '导出指派' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '导出指派任务' })
        await setTaskAssignee(dataSource, 'owner', task.id, 'owner')

        const pkg = await buildJsonExport(dataSource, 'owner')
        await importJsonPackage(dataSource, 'owner', pkg, true)
        const restored = await getTask(dataSource, 'owner', task.id)
        expect(restored.assigneeType).toBe('user')
        expect(restored.assigneeId).toBe('owner')
    })

    it('共享清单的提醒发给责任人（被指派成员）', async () => {
        const list = await createList(dataSource, 'owner', { name: '提醒责任' })
        await share(list.id, 'editor', 'editor')
        const task = await createTask(dataSource, 'owner', list.id, { title: '共享提醒' })

        await expect(resolveReminderReceiver(dataSource, task.id)).resolves.toEqual({ userId: 'owner', source: 'owner' })
        await setTaskAssignee(dataSource, 'owner', task.id, 'editor')
        await expect(resolveReminderReceiver(dataSource, task.id)).resolves.toEqual({ userId: 'editor', source: 'assignee' })
    })

    it('移除成员时清理其在该列表的指派', async () => {
        const list = await createList(dataSource, 'owner', { name: '移除指派' })
        await share(list.id, 'editor', 'editor')
        const task = await createTask(dataSource, 'owner', list.id, { title: '待清理' })
        await setTaskAssignee(dataSource, 'owner', task.id, 'editor')

        await removeListMember(dataSource, 'owner', list.id, 'editor')
        const updated = await getTask(dataSource, 'owner', task.id)
        expect(updated.assigneeId).toBeNull()
    })
})
