import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { deleteTask, updateTask } from '../../../server/services/tasks'
import {
    ackReminderFire,
    createReminder,
    deleteReminder,
    listReminders,
    resolveReminderReceiver,
    updateReminder,
} from '../../../server/services/reminders'

let dataSource: DataSource
let dueAt: string

async function seedUserListTask(userId: string, listId: string, taskId: string): Promise<void> {
    const now = new Date().toISOString()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [userId])
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [listId, userId, '任务', now, now],
    )
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [taskId, listId, '带提醒的任务', dueAt, now, now],
    )
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    await seedUserListTask('user-1', 'list-1', 'task-1')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('提醒服务', () => {
    it('创建提醒并物化 pending fire', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        expect(reminder.channels).toEqual(['webpush'])
        expect(reminder.enabled).toBe(true)
        const fires = await dataSource.query(
            'SELECT channel, state FROM reminder_fires WHERE reminder_id = ?',
            [reminder.id],
        ) as Array<{ channel: string, state: string }>
        expect(fires).toEqual([{ channel: 'webpush', state: 'pending' }])
    })

    it('更新偏移量后重建 fire，列表只返回启用提醒', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        await updateReminder(dataSource, 'user-1', 'task-1', reminder.id, { offsetSeconds: -1800 })
        const fires = await dataSource.query(
            'SELECT fire_at FROM reminder_fires WHERE reminder_id = ?',
            [reminder.id],
        ) as Array<{ fire_at: string }>
        expect(fires).toHaveLength(1)
        expect(fires[0]?.fire_at).toBe(new Date(Date.parse(dueAt) - 1800 * 1000).toISOString())
        expect(await listReminders(dataSource, 'user-1', 'task-1')).toHaveLength(1)
    })

    it('删除提醒为停用并取消 pending fire，保留已发送历史', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        await dataSource.query('UPDATE reminder_fires SET state = \'sent\' WHERE reminder_id = ?', [reminder.id])
        await deleteReminder(dataSource, 'user-1', 'task-1', reminder.id)
        expect(await listReminders(dataSource, 'user-1', 'task-1')).toEqual([])
        const rows = await dataSource.query(
            'SELECT enabled FROM reminders WHERE id = ?',
            [reminder.id],
        ) as Array<{ enabled: number }>
        expect(rows[0]?.enabled).toBe(0)
        const fires = await dataSource.query(
            'SELECT state FROM reminder_fires WHERE reminder_id = ?',
            [reminder.id],
        ) as Array<{ state: string }>
        expect(fires).toEqual([{ state: 'sent' }])
    })

    it('任务到期时间变化后重算 fire', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        const newDue = new Date(Date.parse(dueAt) + 60 * 60 * 1000).toISOString()
        await updateTask(dataSource, 'user-1', 'task-1', { dueAt: newDue })
        const fires = await dataSource.query(
            'SELECT fire_at FROM reminder_fires WHERE reminder_id = ?',
            [reminder.id],
        ) as Array<{ fire_at: string }>
        expect(fires[0]?.fire_at).toBe(new Date(Date.parse(newDue) - 900 * 1000).toISOString())
    })

    it('完成任务或删除任务后取消 pending fire', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        await updateTask(dataSource, 'user-1', 'task-1', { status: 'done' })
        let fires = await dataSource.query('SELECT id FROM reminder_fires WHERE reminder_id = ?', [reminder.id])
        expect(fires).toHaveLength(0)

        await updateTask(dataSource, 'user-1', 'task-1', { status: 'todo' })
        fires = await dataSource.query('SELECT id FROM reminder_fires WHERE reminder_id = ?', [reminder.id])
        expect(fires).toHaveLength(1)

        await deleteTask(dataSource, 'user-1', 'task-1')
        fires = await dataSource.query('SELECT id FROM reminder_fires WHERE reminder_id = ?', [reminder.id])
        expect(fires).toHaveLength(0)
    })

    it('ack 后取消同一 occurrence 的后续通道', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush', 'feishu'],
            escalateAfterSeconds: 60,
        })
        const rows = await dataSource.query(
            'SELECT id, channel, fire_at, state FROM reminder_fires WHERE reminder_id = ? ORDER BY fire_at ASC',
            [reminder.id],
        ) as Array<{ id: string, channel: string, fire_at: string, state: string }>
        expect(rows).toHaveLength(2)
        expect(Date.parse(rows[1]?.fire_at as string) - Date.parse(rows[0]?.fire_at as string)).toBe(60_000)
        await ackReminderFire(dataSource, 'user-1', rows[0]?.id as string)
        const after = await dataSource.query(
            'SELECT id, state FROM reminder_fires WHERE reminder_id = ? ORDER BY fire_at ASC',
            [reminder.id],
        ) as Array<{ id: string, state: string }>
        expect(after[0]?.state).toBe('acked')
        expect(after[1]?.state).toBe('cancelled')
    })

    it('通知点击回写 ack，跨用户不可操作', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        const rows = await dataSource.query(
            'SELECT id FROM reminder_fires WHERE reminder_id = ?',
            [reminder.id],
        ) as Array<{ id: string }>
        const fireId = rows[0]?.id
        expect(fireId).toBeTruthy()
        await expect(ackReminderFire(dataSource, 'user-2', fireId as string))
            .rejects.toMatchObject({ statusCode: 404 })
        await ackReminderFire(dataSource, 'user-1', fireId as string)
        const acked = await dataSource.query(
            'SELECT state, acked_at FROM reminder_fires WHERE id = ?',
            [fireId],
        ) as Array<{ state: string, acked_at: string | null }>
        expect(acked[0]?.state).toBe('acked')
        expect(acked[0]?.acked_at).not.toBeNull()
    })

    it('跨用户不可读写提醒', async () => {
        await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        await expect(listReminders(dataSource, 'user-2', 'task-1')).rejects.toMatchObject({ statusCode: 404 })
    })

    it('接收者优先人类 assignee，agent 回退列表 owner', async () => {
        expect(await resolveReminderReceiver(dataSource, 'task-1')).toEqual({ userId: 'user-1', source: 'owner' })
        await dataSource.query('UPDATE tasks SET assignee_type = \'user\', assignee_id = \'user-2\' WHERE id = ?', ['task-1'])
        expect(await resolveReminderReceiver(dataSource, 'task-1')).toEqual({ userId: 'user-2', source: 'assignee' })
        await dataSource.query('UPDATE tasks SET assignee_type = \'agent\', assignee_id = \'agent-1\' WHERE id = ?', ['task-1'])
        expect(await resolveReminderReceiver(dataSource, 'task-1')).toEqual({ userId: 'user-1', source: 'owner' })
    })
})
