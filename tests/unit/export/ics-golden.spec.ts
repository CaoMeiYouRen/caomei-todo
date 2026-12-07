import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildIcs, type IcsReminder } from '../../../server/services/export/ics'
import type { ExportPackage } from '../../../shared/validation/export'

const exportedAt = '2026-12-07T10:00:00.000Z'

function task(overrides: Partial<ExportPackage['tasks'][number]>): ExportPackage['tasks'][number] {
    return {
        id: 'task-1',
        listId: 'list-1',
        title: '任务',
        notes: null,
        status: 'todo',
        importance: 0,
        dueAt: null,
        dueTz: null,
        scheduledStart: null,
        scheduledEnd: null,
        myDayOn: null,
        rrule: null,
        rruleDtstart: null,
        tz: null,
        nextOccurrenceAt: null,
        sortOrder: 1024,
        version: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
        completedAt: null,
        steps: [],
        tags: [],
        ...overrides,
    }
}

const pkg: ExportPackage = {
    version: 1,
    app: 'caomei-todo',
    exportedAt,
    lists: [],
    groups: [],
    tags: [],
    tasks: [
        task({
            id: 'task-timed',
            title: '交周报, 并归档',
            notes: '第一行\n第二行',
            importance: 1,
            dueAt: '2026-12-09T16:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            tags: [{ id: 'tag-1', name: '重要', color: null }],
        }),
        task({
            id: 'task-allday',
            title: '全天完成项',
            status: 'done',
            dueAt: '2026-12-10T16:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            completedAt: '2026-12-10T03:00:00.000Z',
        }),
        task({
            id: 'task-repeat',
            title: '每周复盘',
            dueAt: '2026-12-11T01:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            rrule: 'FREQ=WEEKLY;BYDAY=FR',
            rruleDtstart: '2026-12-11T01:00:00.000Z',
            tz: 'Asia/Shanghai',
            nextOccurrenceAt: '2026-12-11T01:00:00.000Z',
            scheduledStart: '2026-12-11T01:00:00.000Z',
            scheduledEnd: '2026-12-11T02:00:00.000Z',
        }),
    ],
}

const remindersByTask = new Map<string, IcsReminder[]>([
    ['task-timed', [
        { anchor: 'due', offsetSeconds: -900, absoluteAt: null },
        { anchor: 'absolute', offsetSeconds: null, absoluteAt: '2026-12-08T01:30:00.000Z' },
    ]],
    ['task-allday', [
        { anchor: 'due', offsetSeconds: -3600, absoluteAt: null },
    ]],
    ['task-repeat', [
        { anchor: 'scheduled_start', offsetSeconds: -600, absoluteAt: null },
        { anchor: 'due', offsetSeconds: -90, absoluteAt: null },
    ]],
])

describe('ICS 导出 golden', () => {
    it('字段完整性与固定输出', () => {
        const actual = buildIcs(pkg, remindersByTask)
        const goldenPath = resolve(import.meta.dirname, '../../fixtures/ics/golden.ics')
        if (process.env.UPDATE_GOLDEN === '1') {
            writeFileSync(goldenPath, actual)
        }
        const golden = readFileSync(goldenPath, 'utf8')
        expect(actual).toBe(golden)
    })

    it('无 DUE 的任务不生成 DUE 关联的 VALARM', () => {
        const bare = task({ id: 'bare', title: '无到期' })
        const ics = buildIcs(
            { ...pkg, tasks: [bare] },
            new Map([['bare', [{ anchor: 'due', offsetSeconds: -600, absoluteAt: null }]]]),
        )
        expect(ics).not.toContain('BEGIN:VALARM')
    })
})
