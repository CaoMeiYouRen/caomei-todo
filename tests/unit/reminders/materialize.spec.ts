import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import {
    buildReminderFireCandidates,
    materializeRemindersForTask,
    type ReminderRow,
    type ReminderTaskRow,
} from '../../../server/services/reminders/materialize'

const NOW = new Date('2026-12-06T00:00:00.000Z')

function createTask(overrides: Partial<ReminderTaskRow> = {}): ReminderTaskRow {
    return {
        id: 'task-1',
        status: 'todo',
        due_at: null,
        due_tz: null,
        scheduled_start: null,
        tz: null,
        rrule: null,
        rrule_dtstart: null,
        next_occurrence_at: null,
        deleted_at: null,
        ...overrides,
    }
}

function createReminder(overrides: Partial<ReminderRow> = {}): ReminderRow {
    return {
        id: 'reminder-1',
        task_id: 'task-1',
        anchor: 'due',
        offset_seconds: -900,
        absolute_at: null,
        channels: '["webpush"]',
        enabled: true,
        ...overrides,
    }
}

describe('提醒物化候选', () => {
    it('相对到期提醒按偏移量生成 fire', () => {
        const candidates = buildReminderFireCandidates(
            createTask({ due_at: '2026-12-21T10:00:00.000Z' }),
            [createReminder()],
            NOW,
        )
        expect(candidates).toEqual([{
            reminderId: 'reminder-1',
            taskId: 'task-1',
            occurrenceAt: '',
            channel: 'webpush',
            fireAt: '2026-12-21T09:45:00.000Z',
        }])
    })

    it('全天任务按当地 09:00 提醒', () => {
        const candidates = buildReminderFireCandidates(
            createTask({
                due_at: '2026-12-20T16:00:00.000Z',
                due_tz: 'Asia/Shanghai',
            }),
            [createReminder({ offset_seconds: 0 })],
            NOW,
        )
        expect(candidates[0]?.fireAt).toBe('2026-12-21T01:00:00.000Z')
    })

    it('相对计划开始提醒使用 scheduled_start', () => {
        const candidates = buildReminderFireCandidates(
            createTask({ scheduled_start: '2026-12-21T14:00:00.000Z' }),
            [createReminder({ anchor: 'scheduled_start', offset_seconds: -600 })],
            NOW,
        )
        expect(candidates[0]?.fireAt).toBe('2026-12-21T13:50:00.000Z')
    })

    it('绝对时间提醒归一化为 UTC 且只生成一条', () => {
        const candidates = buildReminderFireCandidates(
            createTask(),
            [createReminder({ anchor: 'absolute', offset_seconds: null, absolute_at: '2026-12-20T14:30:00+08:00' })],
            NOW,
        )
        expect(candidates).toHaveLength(1)
        expect(candidates[0]?.fireAt).toBe('2026-12-20T06:30:00.000Z')
        expect(candidates[0]?.occurrenceAt).toBe('')
    })

    it('同一任务的多条提醒与多个通道分别生成', () => {
        const candidates = buildReminderFireCandidates(
            createTask({ due_at: '2026-12-21T10:00:00.000Z' }),
            [
                createReminder({ id: 'reminder-1', offset_seconds: -86_400 }),
                createReminder({ id: 'reminder-2', offset_seconds: -3600, channels: '["webpush","feishu"]' }),
            ],
            NOW,
        )
        expect(candidates).toHaveLength(3)
        expect(candidates.map((item) => item.fireAt)).toEqual([
            '2026-12-20T10:00:00.000Z',
            '2026-12-21T09:00:00.000Z',
            '2026-12-21T09:05:00.000Z',
        ])
    })

    it('重复任务从当前 occurrence 展开到窗口末端', () => {
        const start = '2026-12-07T01:00:00.000Z'
        const candidates = buildReminderFireCandidates(
            createTask({
                due_at: start,
                tz: 'Asia/Shanghai',
                rrule: 'FREQ=WEEKLY;BYDAY=MO',
                rrule_dtstart: start,
                next_occurrence_at: start,
            }),
            [createReminder({ offset_seconds: 0 })],
            NOW,
        )
        expect(candidates.map((item) => item.fireAt)).toEqual([
            '2026-12-07T01:00:00.000Z',
            '2026-12-14T01:00:00.000Z',
            '2026-12-21T01:00:00.000Z',
            '2026-12-28T01:00:00.000Z',
            '2027-01-04T01:00:00.000Z',
        ])
        expect(candidates.every((item) => item.occurrenceAt !== '')).toBe(true)
    })

    it('窗口外的 fire 不生成', () => {
        const start = '2026-12-07T01:00:00.000Z'
        const candidates = buildReminderFireCandidates(
            createTask({
                due_at: start,
                tz: 'Asia/Shanghai',
                rrule: 'FREQ=DAILY',
                rrule_dtstart: start,
                next_occurrence_at: start,
            }),
            [createReminder({ offset_seconds: 0 })],
            NOW,
        )
        expect(candidates.some((item) => item.fireAt === '2027-01-05T01:00:00.000Z')).toBe(false)
        expect(candidates.some((item) => item.fireAt === '2027-01-04T01:00:00.000Z')).toBe(true)
    })

    it('已完成或已删除任务不生成 fire', () => {
        for (const task of [createTask({ status: 'done', due_at: '2026-12-21T10:00:00.000Z' }), createTask({ deleted_at: '2026-12-06T00:00:00.000Z', due_at: '2026-12-21T10:00:00.000Z' })]) {
            expect(buildReminderFireCandidates(task, [createReminder()], NOW)).toEqual([])
        }
    })

    it('禁用的提醒不生成 fire', () => {
        const candidates = buildReminderFireCandidates(
            createTask({ due_at: '2026-12-21T10:00:00.000Z' }),
            [createReminder({ enabled: false })],
            NOW,
        )
        expect(candidates).toEqual([])
    })
})

describe('提醒物化落库', () => {
    let dataSource: DataSource

    beforeEach(async () => {
        dataSource = createDataSource('sqlite://:memory:')
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()
        const now = new Date().toISOString()
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
        await dataSource.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-1', 'user-1', '任务', now, now],
        )
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            ['task-1', 'list-1', '带提醒的任务', '2026-12-21T10:00:00.000Z', now, now],
        )
        await dataSource.query(
            `INSERT INTO reminders (id, task_id, anchor, offset_seconds, channels, created_at, updated_at)
             VALUES (?, ?, 'due', -900, '["webpush"]', ?, ?)`,
            ['reminder-1', 'task-1', now, now],
        )
    })

    afterEach(async () => {
        await dataSource.destroy()
    })

    it('首次物化插入 pending fire，重复物化不重复插入', async () => {
        const first = await materializeRemindersForTask(dataSource, 'task-1', { now: NOW })
        expect(first).toEqual({ deleted: 0, inserted: 1 })
        const second = await materializeRemindersForTask(dataSource, 'task-1', { now: NOW })
        expect(second).toEqual({ deleted: 1, inserted: 1 })
        const rows = await dataSource.query('SELECT id FROM reminder_fires WHERE task_id = ?', ['task-1'])
        expect(rows).toHaveLength(1)
    })

    it('已发送的 fire 不会被删除', async () => {
        await materializeRemindersForTask(dataSource, 'task-1', { now: NOW })
        await dataSource.query('UPDATE reminder_fires SET state = \'sent\' WHERE task_id = ?', ['task-1'])
        const result = await materializeRemindersForTask(dataSource, 'task-1', { now: NOW })
        expect(result.deleted).toBe(0)
        const rows = await dataSource.query('SELECT state FROM reminder_fires WHERE task_id = ?', ['task-1']) as Array<{ state: string }>
        expect(rows[0]?.state).toBe('sent')
    })

    it('完成任务后取消 pending fire', async () => {
        await materializeRemindersForTask(dataSource, 'task-1', { now: NOW })
        await dataSource.query('UPDATE tasks SET status = \'done\' WHERE id = ?', ['task-1'])
        const result = await materializeRemindersForTask(dataSource, 'task-1', { now: NOW })
        expect(result).toEqual({ deleted: 1, inserted: 0 })
        const rows = await dataSource.query('SELECT id FROM reminder_fires WHERE task_id = ?', ['task-1'])
        expect(rows).toHaveLength(0)
    })
})
