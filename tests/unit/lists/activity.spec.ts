import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { listListActivity } from '../../../server/services/lists/activity'
import { createList } from '../../../server/services/lists'
import { createListInvite, redeemListInvite, revokeListInvite } from '../../../server/services/lists/invites'
import { removeListMember } from '../../../server/services/lists/members'
import { createTask, deleteTask, updateTask } from '../../../server/services/tasks'

let dataSource: DataSource

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id", "name") VALUES (?, ?)', [id, id])
}

async function share(listId: string, role: 'editor' | 'viewer', userId: string): Promise<void> {
    const { code } = await createListInvite(dataSource, 'owner', listId, { role })
    await redeemListInvite(dataSource, userId, code)
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL, "name" text)')
    await dataSource.runMigrations()
    await seedUser('owner')
    await seedUser('editor')
    await seedUser('viewer')
    await seedUser('outsider')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('共享审计时间线', () => {
    it('任务创建 / 完成 / 删除与成员变更可按时间倒序查询', async () => {
        const list = await createList(dataSource, 'owner', { name: '时间线' })
        await share(list.id, 'editor', 'editor')

        const task = await createTask(dataSource, 'editor', list.id, { title: '成员任务' })
        await updateTask(dataSource, 'editor', task.id, { status: 'done' })
        await deleteTask(dataSource, 'editor', task.id)
        await removeListMember(dataSource, 'owner', list.id, 'editor')

        const activity = await listListActivity(dataSource, 'owner', list.id)
        const actions = activity.map((item) => item.action)
        expect(actions).toEqual(expect.arrayContaining(['task_create', 'task_complete', 'task_delete', 'list_member_remove']))
        expect((activity[0]?.at ?? '') >= (activity.at(-1)?.at ?? '')).toBe(true)
        expect(activity.find((item) => item.action === 'task_create')?.actorName).toBe('editor')
    })

    it('邀请码生成与撤销进入时间线', async () => {
        const list = await createList(dataSource, 'owner', { name: '邀请活动' })
        const { invite } = await createListInvite(dataSource, 'owner', list.id, { role: 'viewer' })
        await revokeListInvite(dataSource, 'owner', list.id, invite.id)
        const activity = await listListActivity(dataSource, 'owner', list.id)
        const actions = activity.map((item) => item.action)
        expect(actions).toContain('list_invite_create')
        expect(actions).toContain('list_invite_revoke')
    })

    it('所有成员可读，非成员 404', async () => {
        const list = await createList(dataSource, 'owner', { name: '可见性' })
        await share(list.id, 'viewer', 'viewer')
        await expect(listListActivity(dataSource, 'viewer', list.id)).resolves.toBeInstanceOf(Array)
        await expect(listListActivity(dataSource, 'outsider', list.id)).rejects.toMatchObject({ statusCode: 404 })
    })

    it('分页稳定且不重复', async () => {
        const list = await createList(dataSource, 'owner', { name: '分页' })
        for (let index = 0; index < 5; index += 1) {
            await dataSource.query(
                `INSERT INTO audit_log (id, actor_type, actor_id, action, entity, entity_id, at, meta)
                 VALUES (?, 'user', 'owner', 'list_member_update', 'list', ?, ?, '{}')`,
                [`audit-${index}`, list.id, `2026-12-08T10:0${index}:00.000Z`],
            )
        }
        const first = await listListActivity(dataSource, 'owner', list.id, { limit: 2 })
        const second = await listListActivity(dataSource, 'owner', list.id, { limit: 2, offset: 2 })
        expect(first).toHaveLength(2)
        expect(second).toHaveLength(2)
        expect(first.map((item) => item.id)).not.toEqual(second.map((item) => item.id))
        expect((first[0]?.at ?? '') >= (first[1]?.at ?? '')).toBe(true)
    })

    it('任务移动到其他列表后，历史活动仍归属原列表且目标列表不可见', async () => {
        const source = await createList(dataSource, 'owner', { name: '来源' })
        await share(source.id, 'editor', 'editor')
        const target = await createList(dataSource, 'owner', { name: '目标' })
        await share(target.id, 'editor', 'editor')
        const task = await createTask(dataSource, 'editor', source.id, { title: '移动任务' })
        await updateTask(dataSource, 'editor', task.id, { listId: target.id })

        const sourceActivity = await listListActivity(dataSource, 'owner', source.id)
        expect(sourceActivity.some((item) => item.action === 'task_create')).toBe(true)
        const targetActivity = await listListActivity(dataSource, 'owner', target.id)
        expect(targetActivity.some((item) => item.action === 'task_create')).toBe(false)
    })

    it('任务被物理清理后删除事件仍可查', async () => {
        const list = await createList(dataSource, 'owner', { name: '清理' })
        await share(list.id, 'editor', 'editor')
        const task = await createTask(dataSource, 'editor', list.id, { title: '待清理' })
        await deleteTask(dataSource, 'editor', task.id)
        await dataSource.query('DELETE FROM tasks WHERE id = ?', [task.id])

        const activity = await listListActivity(dataSource, 'owner', list.id)
        expect(activity.some((item) => item.action === 'task_delete')).toBe(true)
    })

    it('agent 审计行不进入共享时间线', async () => {
        const list = await createList(dataSource, 'owner', { name: '过滤 agent' })
        await share(list.id, 'editor', 'editor')
        await dataSource.query(
            `INSERT INTO audit_log (id, actor_type, actor_id, action, entity, entity_id, at, meta)
             VALUES ('agent-audit', 'agent', 'agent-1', 'tasks_update', 'task', 'task-x', ?, '{}')`,
            [new Date().toISOString()],
        )
        const activity = await listListActivity(dataSource, 'owner', list.id)
        expect(activity.map((item) => item.action)).not.toContain('tasks_update')
    })

    it('个人列表不记录任务审计', async () => {
        const list = await createList(dataSource, 'owner', { name: '个人' })
        await createTask(dataSource, 'owner', list.id, { title: '个人任务' })
        const activity = await listListActivity(dataSource, 'owner', list.id)
        expect(activity).toHaveLength(0)
    })
})
