import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDataSource } from '../../../server/database'
import { occurrencesBetween } from '../../../shared/recurrence'
import { buildReminderFireCandidates, materializeRemindersForTask, type ReminderRow, type ReminderTaskRow } from '../../../server/services/reminders/materialize'
import { updateTask } from '../../../server/services/tasks'

function task(overrides: Partial<ReminderTaskRow> = {}): ReminderTaskRow {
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

function reminder(overrides: Partial<ReminderRow> = {}): ReminderRow {
    return {
        id: 'reminder-1',
        task_id: 'task-1',
        anchor: 'due',
        offset_seconds: -900,
        absolute_at: null,
        channels: '["webpush"]',
        escalate_after_seconds: 300,
        enabled: true,
        ...overrides,
    }
}

describe('M2 提醒规则抽查候选', () => {
    it('S01 相对到期 15 分钟', () => {
        const candidates = buildReminderFireCandidates(
            task({ due_at: '2026-12-21T18:00:00+08:00' }),
            [reminder()],
            new Date('2026-12-06T00:00:00.000Z'),
        )
        expect(candidates).toEqual([{
            reminderId: 'reminder-1',
            taskId: 'task-1',
            occurrenceAt: '',
            channel: 'webpush',
            fireAt: '2026-12-21T09:45:00.000Z',
        }])
    })

    it('S02 相对到期 1 天 + 多通道升级', () => {
        const candidates = buildReminderFireCandidates(
            task({ due_at: '2026-12-22T09:00:00+08:00' }),
            [reminder({ offset_seconds: -86_400, channels: '["webpush","feishu"]' })],
            new Date('2026-12-06T00:00:00.000Z'),
        )
        expect(candidates.map((item) => [item.channel, item.fireAt])).toEqual([
            ['webpush', '2026-12-21T01:00:00.000Z'],
            ['feishu', '2026-12-21T01:05:00.000Z'],
        ])
    })

    it('S03 相对计划开始 10 分钟', () => {
        const candidates = buildReminderFireCandidates(
            task({ scheduled_start: '2026-12-21T14:00:00+08:00' }),
            [reminder({ anchor: 'scheduled_start', offset_seconds: -600 })],
            new Date('2026-12-06T00:00:00.000Z'),
        )
        expect(candidates[0]?.fireAt).toBe('2026-12-21T05:50:00.000Z')
    })

    it('S04 绝对时间', () => {
        const candidates = buildReminderFireCandidates(
            task(),
            [reminder({ anchor: 'absolute', offset_seconds: null, absolute_at: '2026-12-20T14:30:00+08:00' })],
            new Date('2026-12-06T00:00:00.000Z'),
        )
        expect(candidates).toHaveLength(1)
        expect(candidates[0]?.fireAt).toBe('2026-12-20T06:30:00.000Z')
    })

    it('S05 同一任务多条提醒', () => {
        const candidates = buildReminderFireCandidates(
            task({ due_at: '2026-12-21T10:00:00.000Z' }),
            [
                reminder({ id: 'reminder-1', offset_seconds: -86_400 }),
                reminder({ id: 'reminder-2', offset_seconds: -3600 }),
                reminder({ id: 'reminder-3', anchor: 'absolute', offset_seconds: null, absolute_at: '2026-12-20T14:30:00+08:00' }),
            ],
            new Date('2026-12-06T00:00:00.000Z'),
        )
        expect(candidates.map((item) => item.fireAt).sort()).toEqual([
            '2026-12-20T06:30:00.000Z',
            '2026-12-20T10:00:00.000Z',
            '2026-12-21T09:00:00.000Z',
        ])
    })

    it('S06 全天任务按当地 09:00', () => {
        const candidates = buildReminderFireCandidates(
            task({ due_at: '2026-12-20T16:00:00.000Z', due_tz: 'Asia/Shanghai' }),
            [reminder({ offset_seconds: 0 })],
            new Date('2026-12-06T00:00:00.000Z'),
        )
        expect(candidates[0]?.fireAt).toBe('2026-12-21T01:00:00.000Z')
    })

    it('S08 间隔 + COUNT 只生成 5 次', () => {
        const start = '2026-12-07T01:00:00.000Z'
        const candidates = buildReminderFireCandidates(
            task({
                due_at: start,
                tz: 'Asia/Shanghai',
                rrule: 'FREQ=DAILY;INTERVAL=2;COUNT=5',
                rrule_dtstart: start,
                next_occurrence_at: start,
            }),
            [reminder({ offset_seconds: 0 })],
            new Date('2026-12-06T00:00:00.000Z'),
        )
        expect(candidates).toHaveLength(5)
        expect(candidates.at(-1)?.fireAt).toBe('2026-12-15T01:00:00.000Z')
    })

    it('S09 春季 DST 不存在时间顺延', () => {
        const occurrences = occurrencesBetween(
            'FREQ=DAILY',
            '2027-03-13T07:30:00.000Z',
            'America/New_York',
            '2027-03-13T00:00:00.000Z',
            '2027-03-15T23:59:59.000Z',
        )
        expect(occurrences).toContain('2027-03-14T07:30:00.000Z')
    })

    it('S10 秋季 DST 重复时间只取第一次', () => {
        const occurrences = occurrencesBetween(
            'FREQ=DAILY',
            '2026-10-24T00:30:00.000Z',
            'Europe/London',
            '2026-10-24T00:00:00.000Z',
            '2026-10-26T23:59:59.000Z',
        )
        expect(occurrences).toContain('2026-10-25T00:30:00.000Z')
        expect(occurrences).not.toContain('2026-10-25T01:30:00.000Z')
    })
})

describe('S07 每周重复 + 本次完成', () => {
    let dataSource: DataSource

    beforeEach(async () => {
        dataSource = createDataSource('sqlite://:memory:')
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()
        const now = '2026-12-06T00:00:00.000Z'
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
        await dataSource.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-1', 'user-1', '任务', now, now],
        )
        const start = '2026-12-07T01:00:00.000Z'
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, due_at, tz, rrule, rrule_dtstart, next_occurrence_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ['task-1', 'list-1', '每周任务', start, 'Asia/Shanghai', 'FREQ=WEEKLY;BYDAY=MO', start, start, now, now],
        )
        await dataSource.query(
            `INSERT INTO reminders (id, task_id, anchor, offset_seconds, channels, escalate_after_seconds, created_at, updated_at)
             VALUES (?, ?, 'due', 0, '["webpush"]', 300, ?, ?)`,
            ['reminder-1', 'task-1', now, now],
        )
        await materializeRemindersForTask(dataSource, 'task-1', { now: new Date('2026-12-06T00:00:00.000Z') })
    })

    afterEach(async () => {
        await dataSource.destroy()
    })

    it('完成 12-07 后取消本次并预生成 12-14', async () => {
        const before = await dataSource.query(
            'SELECT occurrence_at, state FROM reminder_fires ORDER BY occurrence_at',
        ) as Array<{ occurrence_at: string, state: string }>
        expect(before[0]).toEqual({ occurrence_at: '2026-12-07T01:00:00.000Z', state: 'pending' })

        // 固定系统时间：updateTask 内部按真实时钟预生成提醒，真实日期越过 12-14 后窗口判定会漂移。
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date('2026-12-06T00:00:00.000Z'))
        try {
            await updateTask(dataSource, 'user-1', 'task-1', { status: 'done' })
        } finally {
            vi.useRealTimers()
        }
        const taskRows = await dataSource.query(
            'SELECT status, due_at, next_occurrence_at, rrule FROM tasks WHERE id = ?',
            ['task-1'],
        ) as Array<{ status: string, due_at: string, next_occurrence_at: string, rrule: string }>
        expect(taskRows[0]?.status).toBe('todo')
        expect(taskRows[0]?.due_at).toBe('2026-12-14T01:00:00.000Z')
        expect(taskRows[0]?.rrule).toBe('FREQ=WEEKLY;BYDAY=MO')

        const after = await dataSource.query(
            'SELECT occurrence_at, state FROM reminder_fires WHERE state = \'pending\' ORDER BY occurrence_at',
        ) as Array<{ occurrence_at: string, state: string }>
        expect(after.some((row) => row.occurrence_at === '2026-12-07T01:00:00.000Z')).toBe(false)
        expect(after.some((row) => row.occurrence_at === '2026-12-14T01:00:00.000Z')).toBe(true)
    })
})
