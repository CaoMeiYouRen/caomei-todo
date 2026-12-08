import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import { createListInvite, redeemListInvite } from '../../../server/services/lists/invites'
import {
    isShareNotifyEnabled,
    recordShareTaskEvent,
    runShareNotificationTick,
    setShareNotifyEnabled,
    type ShareNotificationTarget,
} from '../../../server/services/share-notifications'
import { createTask, deleteTask, updateTask } from '../../../server/services/tasks'
import { batchTasks } from '../../../server/services/batch'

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
    await seedUser('member')
    await seedUser('viewer')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('共享变更通知', () => {
    it('任务创建 / 完成 / 删除给其他成员生成事件，自身操作不通知', async () => {
        const list = await createList(dataSource, 'owner', { name: '通知' })
        await share(list.id, 'editor', 'member')
        const task = await createTask(dataSource, 'member', list.id, { title: '成员建的任务' })
        await updateTask(dataSource, 'member', task.id, { status: 'done' })
        await deleteTask(dataSource, 'member', task.id)

        const rows: Array<{ recipient_id: string, actor_id: string, action: string }> = await dataSource.query(
            'SELECT recipient_id, actor_id, action FROM share_notification_events ORDER BY created_at, action',
        )
        expect(rows.map((row) => row.action)).toEqual(expect.arrayContaining(['create', 'complete', 'delete']))
        expect(rows.every((row) => row.actor_id === 'member')).toBe(true)
        expect(rows.every((row) => row.recipient_id === 'owner')).toBe(true)
    })

    it('批量完成与删除同样产生通知事件', async () => {
        const list = await createList(dataSource, 'owner', { name: '批量通知' })
        await share(list.id, 'editor', 'member')
        const task = await createTask(dataSource, 'owner', list.id, { title: '批量任务' })

        await batchTasks(dataSource, 'member', { action: 'complete', taskIds: [task.id] })
        const rows: Array<{ action: string, recipient_id: string }> = await dataSource.query(
            'SELECT action, recipient_id FROM share_notification_events ORDER BY created_at',
        )
        expect(rows.some((row) => row.action === 'complete' && row.recipient_id === 'owner')).toBe(true)
    })

    it('成员关闭通知后不再记录', async () => {
        expect(await isShareNotifyEnabled(dataSource, 'member')).toBe(true)
        await setShareNotifyEnabled(dataSource, 'member', false)
        expect(await isShareNotifyEnabled(dataSource, 'member')).toBe(false)

        const list = await createList(dataSource, 'owner', { name: '关闭通知' })
        await share(list.id, 'editor', 'member')
        const count = await recordShareTaskEvent(dataSource, {
            listId: list.id,
            taskId: 'task-1',
            actorId: 'owner',
            action: 'create',
        })
        expect(count).toBe(0)
    })

    it('5 分钟聚合后只发一条且不含任务正文', async () => {
        const list = await createList(dataSource, 'owner', { name: '聚合列表' })
        await share(list.id, 'editor', 'member')
        for (const taskId of ['task-1', 'task-2']) {
            await recordShareTaskEvent(dataSource, {
                listId: list.id,
                taskId,
                actorId: 'owner',
                action: 'create',
            })
        }
        const target: ShareNotificationTarget[] = []
        const dispatcher = async (_userId: string, input: ShareNotificationTarget) => {
            target.push(input)
            return { ok: true }
        }

        const early = await runShareNotificationTick(dataSource, new Date(), { dispatcher })
        expect(early.sent).toBe(0)

        const result = await runShareNotificationTick(dataSource, new Date(Date.now() + 6 * 60 * 1000), { dispatcher })
        expect(result.sent).toBe(1)
        expect(target).toEqual([{ listId: list.id, listName: '聚合列表', count: 2 }])
        expect(JSON.stringify(target)).not.toContain('任务')
        const pending: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM share_notification_events WHERE sent_at IS NULL',
        )
        expect(Number(pending[0]?.count ?? 0)).toBe(0)
    })

    it('同一组内窗口外的新事件不会被本次回写吞掉', async () => {
        const list = await createList(dataSource, 'owner', { name: '边界' })
        await share(list.id, 'editor', 'member')
        const t0 = new Date('2026-12-08T10:00:00.000Z')
        const at = (offset: number): string => new Date(t0.getTime() + offset).toISOString()
        const insertEvent = async (id: string, offsetMinutes: number): Promise<void> => {
            await dataSource.query(
                `INSERT INTO share_notification_events (id, recipient_id, list_id, task_id, actor_id, action, created_at, sent_at, attempts)
                 VALUES (?, 'member', ?, ?, 'owner', 'create', ?, NULL, 0)`,
                [id, list.id, `task-${id}`, at(offsetMinutes * 60 * 1000)],
            )
        }
        await insertEvent('evt-old', 0)
        await insertEvent('evt-new', 3)

        const calls: ShareNotificationTarget[] = []
        const dispatcher = async (_userId: string, target: ShareNotificationTarget) => {
            calls.push(target)
            return { ok: true }
        }

        // cutoff = t0 + 1min：evt-old 入窗，evt-new（t0+3min）不得被本次回写吞掉。
        const first = await runShareNotificationTick(dataSource, new Date(at(6 * 60 * 1000)), { dispatcher })
        expect(first.sent).toBe(1)
        expect(calls).toHaveLength(1)
        expect(calls[0]?.count).toBe(1)
        const afterFirst: Array<{ id: string, sent_at: string | null }> = await dataSource.query(
            'SELECT id, sent_at FROM share_notification_events ORDER BY id',
        )
        expect(afterFirst.find((row) => row.id === 'evt-new')?.sent_at).toBeNull()

        const second = await runShareNotificationTick(dataSource, new Date(at(12 * 60 * 1000)), { dispatcher })
        expect(second.sent).toBe(1)
        expect(calls).toHaveLength(2)
        expect(calls[1]?.count).toBe(1)
    })

    it('关闭通知后已排队事件不再发送', async () => {
        const list = await createList(dataSource, 'owner', { name: '关闭排队' })
        await share(list.id, 'editor', 'member')
        await recordShareTaskEvent(dataSource, { listId: list.id, taskId: 'task-1', actorId: 'owner', action: 'create' })
        await setShareNotifyEnabled(dataSource, 'member', false)
        let called = 0
        const result = await runShareNotificationTick(dataSource, new Date(Date.now() + 6 * 60 * 1000), {
            dispatcher: async () => {
                called += 1
                return { ok: true }
            },
        })
        expect(called).toBe(0)
        expect(result.skipped).toBe(1)
    })

    it('被移除成员的排队事件不发送', async () => {
        const list = await createList(dataSource, 'owner', { name: '移除排队' })
        await share(list.id, 'editor', 'member')
        await recordShareTaskEvent(dataSource, { listId: list.id, taskId: 'task-1', actorId: 'owner', action: 'create' })
        await dataSource.query(
            'UPDATE list_members SET deleted_at = ? WHERE list_id = ? AND principal_id = ?',
            [new Date().toISOString(), list.id, 'member'],
        )
        let called = 0
        const result = await runShareNotificationTick(dataSource, new Date(Date.now() + 6 * 60 * 1000), {
            dispatcher: async () => {
                called += 1
                return { ok: true }
            },
        })
        expect(called).toBe(0)
        expect(result.sent).toBe(0)
    })

    it('不可重试的失败一次后放弃', async () => {
        const list = await createList(dataSource, 'owner', { name: '不可重试' })
        await share(list.id, 'editor', 'member')
        await recordShareTaskEvent(dataSource, { listId: list.id, taskId: 'task-1', actorId: 'owner', action: 'create' })
        let called = 0
        const dispatcher = async () => {
            called += 1
            return { ok: false, error: '没有可用的推送订阅', retryable: false }
        }
        await runShareNotificationTick(dataSource, new Date(Date.now() + 6 * 60 * 1000), { dispatcher })
        const second = await runShareNotificationTick(dataSource, new Date(Date.now() + 12 * 60 * 1000), { dispatcher })
        expect(called).toBe(1)
        expect(second.sent).toBe(0)
    })

    it('发送失败保留事件，3 次后放弃', async () => {
        const list = await createList(dataSource, 'owner', { name: '失败' })
        await share(list.id, 'editor', 'member')
        await recordShareTaskEvent(dataSource, {
            listId: list.id,
            taskId: 'task-1',
            actorId: 'owner',
            action: 'create',
        })
        const dispatcher = async () => ({ ok: false, error: '推送失败', retryable: true })
        const later = new Date(Date.now() + 6 * 60 * 1000)

        const first = await runShareNotificationTick(dataSource, later, { dispatcher })
        expect(first.failed).toBe(1)
        const afterFirst: Array<{ attempts: number, sent_at: string | null }> = await dataSource.query(
            'SELECT attempts, sent_at FROM share_notification_events',
        )
        expect(Number(afterFirst[0]?.attempts)).toBe(1)
        expect(afterFirst[0]?.sent_at).toBeNull()

        await runShareNotificationTick(dataSource, later, { dispatcher })
        const third = await runShareNotificationTick(dataSource, later, { dispatcher })
        expect(third.failed).toBe(1)
        const afterThird: Array<{ attempts: number, sent_at: string | null }> = await dataSource.query(
            'SELECT attempts, sent_at FROM share_notification_events',
        )
        expect(Number(afterThird[0]?.attempts)).toBe(3)
        expect(afterThird[0]?.sent_at).not.toBeNull()

        const fourth = await runShareNotificationTick(dataSource, later, { dispatcher })
        expect(fourth.failed).toBe(0)
    })
})
