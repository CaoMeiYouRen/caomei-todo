import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import { listMyDaySuggestions } from '../../../server/services/suggestions'
import { createTask } from '../../../server/services/tasks'

let dataSource: DataSource
let listId: string
let otherListId: string

const today = '2026-12-07'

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

async function seed(overrides: Partial<Parameters<typeof createTask>[3]>, owner = 'user-1', targetList = listId) {
    return createTask(dataSource, owner, targetList, { title: '任务', ...overrides })
}

describe('我的一天的建议', () => {
    it('四类来源各归入一次，并按优先级排序', async () => {
        await seed({ title: '逾期', dueAt: '2026-12-06T09:00:00.000Z', dueTz: 'UTC' })
        await seed({ title: '今天到期', dueAt: '2026-12-07T09:00:00.000Z', dueTz: 'UTC' })
        await seed({ title: '重要', importance: 1 })
        const yesterday = await seed({ title: '昨日未完成' })
        await dataSource.query('UPDATE tasks SET my_day_on = ? WHERE id = ?', ['2026-12-06', yesterday.id])

        const result = await listMyDaySuggestions(dataSource, 'user-1', today, 'UTC')
        expect(result.suggestions.map((item) => [item.title, item.reason])).toEqual([
            ['逾期', 'overdue'],
            ['今天到期', 'due-today'],
            ['重要', 'important'],
            ['昨日未完成', 'yesterday'],
        ])
    })

    it('同一条任务只出现一次，逾期优先于重要', async () => {
        await seed({
            title: '逾期且重要',
            importance: 1,
            dueAt: '2026-12-05T09:00:00.000Z',
            dueTz: 'UTC',
        })

        const result = await listMyDaySuggestions(dataSource, 'user-1', today, 'UTC')
        expect(result.suggestions).toHaveLength(1)
        expect(result.suggestions[0]?.reason).toBe('overdue')
    })

    it('已在今天我的一天的任务、已完成与其他用户任务不出现', async () => {
        const inMyDay = await seed({ title: '已在我的一天', importance: 1 })
        await dataSource.query('UPDATE tasks SET my_day_on = ? WHERE id = ?', [today, inMyDay.id])
        const done = await seed({ title: '已完成', importance: 1 })
        await dataSource.query('UPDATE tasks SET status = ? WHERE id = ?', ['done', done.id])
        await seed({ title: '别人的', importance: 1 }, 'user-2', otherListId)

        const result = await listMyDaySuggestions(dataSource, 'user-1', today, 'UTC')
        expect(result.suggestions).toEqual([])
    })

    it('按任务自身时区判断今天到期', async () => {
        // UTC 2026-12-07T16:30Z 是 Asia/Shanghai 的 2026-12-08 00:30，不算今天。
        await seed({ title: '上海明天', dueAt: '2026-12-07T16:30:00.000Z', dueTz: 'Asia/Shanghai' })

        const utc = await listMyDaySuggestions(dataSource, 'user-1', today, 'UTC')
        expect(utc.suggestions).toEqual([])
        const shanghai = await listMyDaySuggestions(dataSource, 'user-1', '2026-12-08', 'Asia/Shanghai')
        expect(shanghai.suggestions[0]?.reason).toBe('due-today')
    })
})
