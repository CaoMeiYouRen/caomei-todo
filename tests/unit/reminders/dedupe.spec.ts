import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createReminder, listReminders, updateReminder } from '../../../server/services/reminders'
import { isSameReminderSlot, uniqueChannels } from '../../../lib/reminder-slot'

let dataSource: DataSource
let dueAt: string

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    const now = new Date().toISOString()
    dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['list-1', 'user-1', '任务', now, now],
    )
    await dataSource.query(
        'INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        ['task-1', 'list-1', '带提醒的任务', dueAt, now, now],
    )
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('提醒时间槽去重', () => {
    it('相对时间比较偏移量，绝对时间比较时刻', () => {
        expect(isSameReminderSlot({ anchor: 'due', offsetSeconds: -1800 }, { anchor: 'due', offsetSeconds: -1800 })).toBe(true)
        expect(isSameReminderSlot({ anchor: 'due', offsetSeconds: -1800 }, { anchor: 'due', offsetSeconds: -900 })).toBe(false)
        expect(isSameReminderSlot({ anchor: 'due', offsetSeconds: -1800 }, { anchor: 'scheduled_start', offsetSeconds: -1800 })).toBe(false)
        const at = '2026-12-10T10:00:00.000Z'
        expect(isSameReminderSlot({ anchor: 'absolute', absoluteAt: at }, { anchor: 'absolute', absoluteAt: '2026-12-10T18:00:00+08:00' })).toBe(true)
    })

    it('渠道去重', () => {
        expect(uniqueChannels(['webpush', 'webpush', 'telegram'])).toEqual(['webpush', 'telegram'])
    })

    it('同一时间不能创建第二条提醒', async () => {
        await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -1800,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        await expect(createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -1800,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })).rejects.toMatchObject({ data: { code: 'reminder_duplicate' } })
        expect(await listReminders(dataSource, 'user-1', 'task-1')).toHaveLength(1)
    })

    it('更新自身到同一时间允许，改到别处冲突时报错', async () => {
        const first = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -1800,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        const second = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        // 加到别的渠道：同一时间槽，仍允许编辑自身。
        await expect(updateReminder(dataSource, 'user-1', 'task-1', first.id, {
            channels: ['webpush', 'telegram'],
        })).resolves.toBeTruthy()
        // 改到与另一条相同时刻：拒绝。
        await expect(updateReminder(dataSource, 'user-1', 'task-1', second.id, {
            offsetSeconds: -1800,
        })).rejects.toMatchObject({ data: { code: 'reminder_duplicate' } })
    })

    it('重复渠道写入只保留一次', async () => {
        const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -600,
            channels: ['webpush', 'webpush', 'telegram'],
            escalateAfterSeconds: 300,
        })
        expect(reminder.channels).toEqual(['webpush', 'telegram'])
    })
})
