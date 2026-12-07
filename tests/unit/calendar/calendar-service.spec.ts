import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { listCalendarEvents } from '../../../server/services/calendar'
import { createList } from '../../../server/services/lists'
import { createTask } from '../../../server/services/tasks'

let dataSource: DataSource
let listId: string
let otherListId: string

const from = '2026-12-07T00:00:00.000Z'
const to = '2026-12-14T00:00:00.000Z'

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
    listId = (await createList(dataSource, 'user-1', { name: '工作' })).id
    otherListId = (await createList(dataSource, 'user-2', { name: '别人的' })).id
})

afterEach(async () => {
    await dataSource.destroy()
})

async function seedTask(overrides: Partial<Parameters<typeof createTask>[3]>, owner = 'user-1', targetList = listId) {
    return createTask(dataSource, owner, targetList, { title: '任务', ...overrides })
}

describe('日历聚合', () => {
    it('due 含区间端点，区间外排除', async () => {
        await seedTask({ dueAt: from, dueTz: 'UTC', title: '起点' })
        await seedTask({ dueAt: to, dueTz: 'UTC', title: '终点' })
        await seedTask({ dueAt: '2026-12-06T23:59:59.000Z', dueTz: 'UTC', title: '区间前' })
        await seedTask({ dueAt: '2026-12-14T00:00:01.000Z', dueTz: 'UTC', title: '区间后' })

        const result = await listCalendarEvents(dataSource, 'user-1', { from, to })
        expect(result.events.map((event) => event.title)).toEqual(['起点', '终点'])
        expect(result.events.every((event) => event.kind === 'due')).toBe(true)
    })

    it('区分全天 due 与定时 due', async () => {
        await seedTask({ dueAt: '2026-12-08T00:00:00.000Z', dueTz: 'UTC', title: '全天' })
        await seedTask({ dueAt: '2026-12-08T09:30:00.000Z', dueTz: 'UTC', title: '定时' })

        const result = await listCalendarEvents(dataSource, 'user-1', { from, to })
        const allDay = result.events.find((event) => event.title === '全天')
        const timed = result.events.find((event) => event.title === '定时')
        expect(allDay?.allDay).toBe(true)
        expect(timed?.allDay).toBe(false)
    })

    it('计划时间块按相交纳入，未相交排除', async () => {
        await seedTask({
            scheduledStart: '2026-12-06T23:00:00.000Z',
            scheduledEnd: '2026-12-07T01:00:00.000Z',
            title: '跨起点',
        })
        await seedTask({
            scheduledStart: '2026-12-10T02:00:00.000Z',
            scheduledEnd: '2026-12-10T03:00:00.000Z',
            title: '区间内',
        })
        await seedTask({
            scheduledStart: '2026-12-06T20:00:00.000Z',
            scheduledEnd: '2026-12-06T21:00:00.000Z',
            title: '区间外',
        })

        const result = await listCalendarEvents(dataSource, 'user-1', { from, to })
        expect(result.events.map((event) => event.title)).toEqual(['跨起点', '区间内'])
        expect(result.events.every((event) => event.kind === 'scheduled')).toBe(true)
        expect(result.events[0]?.end).toBe('2026-12-07T01:00:00.000Z')
    })

    it('AI 任务只返回标记，不占时间块', async () => {
        const agentTask = await seedTask({
            dueAt: '2026-12-09T08:00:00.000Z',
            dueTz: 'UTC',
            scheduledStart: '2026-12-09T08:00:00.000Z',
            scheduledEnd: '2026-12-09T09:00:00.000Z',
            title: '代理任务',
        })
        await dataSource.query('UPDATE tasks SET assignee_type = ?, assignee_id = ? WHERE id = ?', ['agent', 'agent-1', agentTask.id])

        const result = await listCalendarEvents(dataSource, 'user-1', { from, to })
        expect(result.events).toHaveLength(1)
        expect(result.events[0]).toMatchObject({
            kind: 'marker',
            assigneeType: 'agent',
            title: '代理任务',
        })
    })

    it('重复任务按区间展开 occurrence', async () => {
        await seedTask({
            title: '每日站会',
            dueAt: '2026-12-07T09:00:00.000Z',
            dueTz: 'UTC',
            rrule: 'FREQ=DAILY;COUNT=3',
            rruleDtstart: '2026-12-07T09:00:00.000Z',
            tz: 'UTC',
        })

        const result = await listCalendarEvents(dataSource, 'user-1', { from, to })
        expect(result.events.map((event) => event.start)).toEqual([
            '2026-12-07T09:00:00.000Z',
            '2026-12-08T09:00:00.000Z',
            '2026-12-09T09:00:00.000Z',
        ])
        expect(result.events.every((event) => event.recurring)).toBe(true)
    })

    it('不返回其他用户任务与已取消任务', async () => {
        await seedTask({ dueAt: '2026-12-09T00:00:00.000Z', dueTz: 'UTC', title: '自己的' })
        await seedTask({ dueAt: '2026-12-09T00:00:00.000Z', dueTz: 'UTC', title: '别人的' }, 'user-2', otherListId)
        const cancelled = await seedTask({ dueAt: '2026-12-09T00:00:00.000Z', dueTz: 'UTC', title: '已取消' })
        await dataSource.query('UPDATE tasks SET status = ? WHERE id = ?', ['cancelled', cancelled.id])

        const result = await listCalendarEvents(dataSource, 'user-1', { from, to })
        expect(result.events.map((event) => event.title)).toEqual(['自己的'])
    })
})
