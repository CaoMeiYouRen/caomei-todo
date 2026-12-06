import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList, listLists, updateList } from '../../../server/services/lists'
import {
    createStep,
    createTask,
    deleteStep,
    deleteTask,
    getTask,
    listTasks,
    reorderTasks,
    restoreTask,
    skipOccurrence,
    updateStep,
    updateTask,
} from '../../../server/services/tasks'

let dataSource: DataSource
let defaultListId: string

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
    const lists = await listLists(dataSource, 'user-1')
    defaultListId = lists.lists[0]!.id
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('任务服务', () => {
    it('创建任务并分离到期与计划时间块', async () => {
        const created = await createTask(dataSource, 'user-1', defaultListId, {
            title: '交周报',
            notes: '第一行\n第二行',
            importance: 1,
            dueAt: '2026-12-10T09:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            scheduledStart: '2026-12-09T01:00:00.000Z',
            scheduledEnd: '2026-12-09T02:00:00.000Z',
            myDayOn: '2026-12-09',
        })
        expect(created.title).toBe('交周报')
        expect(created.dueAt).toBe('2026-12-10T09:00:00.000Z')
        expect(created.scheduledStart).toBe('2026-12-09T01:00:00.000Z')
        expect(created.scheduledEnd).toBe('2026-12-09T02:00:00.000Z')
        expect(created.myDayOn).toBe('2026-12-09')
        expect(created.status).toBe('todo')
        expect(created.steps).toEqual([])

        const list = await listTasks(dataSource, 'user-1', defaultListId)
        expect(list).toHaveLength(1)
        expect(list[0]?.id).toBe(created.id)
    })

    it('更新任务状态时维护 completedAt', async () => {
        const created = await createTask(dataSource, 'user-1', defaultListId, { title: '完成任务' })
        const done = await updateTask(dataSource, 'user-1', created.id, { status: 'done' })
        expect(done.status).toBe('done')
        expect(done.completedAt).toBeTruthy()

        const reopened = await updateTask(dataSource, 'user-1', created.id, { status: 'todo' })
        expect(reopened.completedAt).toBeNull()
    })

    it('软删除与恢复任务', async () => {
        const created = await createTask(dataSource, 'user-1', defaultListId, { title: '可恢复' })
        await deleteTask(dataSource, 'user-1', created.id)
        expect(await listTasks(dataSource, 'user-1', defaultListId)).toHaveLength(0)
        const restored = await restoreTask(dataSource, 'user-1', created.id)
        expect(restored.id).toBe(created.id)
        expect(restored.title).toBe('可恢复')
    })

    it('按 owner 隔离任务与列表', async () => {
        const created = await createTask(dataSource, 'user-1', defaultListId, { title: '私有任务' })
        await expect(getTask(dataSource, 'user-2', created.id)).rejects.toMatchObject({ statusCode: 404 })
        await expect(createTask(dataSource, 'user-2', defaultListId, { title: '越权' }))
            .rejects.toMatchObject({ statusCode: 404 })
    })

    it('移动任务到另一个列表并保持数据', async () => {
        const created = await createTask(dataSource, 'user-1', defaultListId, { title: '移动任务' })
        const second = await createList(dataSource, 'user-1', { name: '第二列表' })
        const moved = await updateTask(dataSource, 'user-1', created.id, { listId: second.id })
        expect(moved.listId).toBe(second.id)
        expect(await listTasks(dataSource, 'user-1', defaultListId)).toHaveLength(0)
        expect(await listTasks(dataSource, 'user-1', second.id)).toHaveLength(1)
    })

    it('步骤增删改、勾选与软删除', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '带步骤' })
        const first = await createStep(dataSource, 'user-1', task.id, { title: '第一步' })
        const second = await createStep(dataSource, 'user-1', task.id, { title: '第二步' })
        expect(first.sortOrder).toBeLessThan(second.sortOrder)

        const updated = await updateStep(dataSource, 'user-1', second.id, { title: '第二步改名', done: true, sortOrder: 512 })
        expect(updated.title).toBe('第二步改名')
        expect(updated.done).toBe(true)

        await deleteStep(dataSource, 'user-1', first.id)
        const detail = await getTask(dataSource, 'user-1', task.id)
        expect(detail.steps).toHaveLength(1)
        expect(detail.steps[0]?.id).toBe(second.id)

        const rows: Array<{ deleted_at: string | null }> = await dataSource.query(
            'SELECT deleted_at FROM task_steps WHERE id = ?',
            [first.id],
        )
        expect(rows[0]?.deleted_at).toBeTruthy()
    })

    it('按列表排序模式返回任务', async () => {
        const taskA = await createTask(dataSource, 'user-1', defaultListId, {
            title: 'Bravo',
            dueAt: '2026-12-10T00:00:00.000Z',
        })
        const taskB = await createTask(dataSource, 'user-1', defaultListId, {
            title: 'Alpha',
            importance: 1,
        })
        const taskC = await createTask(dataSource, 'user-1', defaultListId, {
            title: 'Charlie',
            dueAt: '2026-12-08T00:00:00.000Z',
        })

        await updateList(dataSource, 'user-1', defaultListId, { sortMode: 'due' })
        expect((await listTasks(dataSource, 'user-1', defaultListId)).map((task) => task.id))
            .toEqual([taskC.id, taskA.id, taskB.id])

        await updateList(dataSource, 'user-1', defaultListId, { sortMode: 'importance' })
        expect((await listTasks(dataSource, 'user-1', defaultListId))[0]?.id).toBe(taskB.id)

        await updateList(dataSource, 'user-1', defaultListId, { sortMode: 'alpha' })
        expect((await listTasks(dataSource, 'user-1', defaultListId)).map((task) => task.title))
            .toEqual(['Alpha', 'Bravo', 'Charlie'])

        await dataSource.query('UPDATE tasks SET created_at = ? WHERE id = ?', ['2026-01-01T00:00:00.000Z', taskA.id])
        await dataSource.query('UPDATE tasks SET created_at = ? WHERE id = ?', ['2026-01-02T00:00:00.000Z', taskB.id])
        await dataSource.query('UPDATE tasks SET created_at = ? WHERE id = ?', ['2026-01-03T00:00:00.000Z', taskC.id])
        await updateList(dataSource, 'user-1', defaultListId, { sortMode: 'created' })
        expect((await listTasks(dataSource, 'user-1', defaultListId)).map((task) => task.id))
            .toEqual([taskC.id, taskB.id, taskA.id])
    })

    it('手动排序持久化，非 manual 模式拒绝重排', async () => {
        const first = await createTask(dataSource, 'user-1', defaultListId, { title: '第一' })
        const second = await createTask(dataSource, 'user-1', defaultListId, { title: '第二' })
        await reorderTasks(dataSource, 'user-1', defaultListId, [second.id, first.id])
        expect((await listTasks(dataSource, 'user-1', defaultListId)).map((task) => task.id))
            .toEqual([second.id, first.id])

        await updateList(dataSource, 'user-1', defaultListId, { sortMode: 'alpha' })
        await expect(reorderTasks(dataSource, 'user-1', defaultListId, [first.id, second.id]))
            .rejects.toMatchObject({ statusCode: 400 })
        await expect(reorderTasks(dataSource, 'user-1', defaultListId, [first.id, first.id]))
            .rejects.toMatchObject({ statusCode: 400 })
    })

    it('重复任务完成一次后推进到下一次', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, {
            title: '每日站会',
            dueAt: '2026-12-06T01:00:00.000Z',
            rrule: 'FREQ=DAILY',
            tz: 'Asia/Shanghai',
        })
        expect(task.nextOccurrenceAt).toBe('2026-12-06T01:00:00.000Z')

        const next = await updateTask(dataSource, 'user-1', task.id, { status: 'done' })
        expect(next.status).toBe('todo')
        expect(next.dueAt).toBe('2026-12-07T01:00:00.000Z')
        const rows: Array<{ state: string }> = await dataSource.query(
            'SELECT state FROM task_occurrences WHERE task_id = ? ORDER BY occurrence_at',
            [task.id],
        )
        expect(rows.map((row) => row.state)).toEqual(['done'])

        await updateTask(dataSource, 'user-1', task.id, { status: 'done' })
        expect((await getTask(dataSource, 'user-1', task.id)).dueAt).toBe('2026-12-08T01:00:00.000Z')
    })

    it('跳过 occurrence 记录 skipped 并推进', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, {
            title: '每周复盘',
            dueAt: '2026-12-07T10:00:00.000Z',
            rrule: 'FREQ=WEEKLY',
            tz: 'Asia/Shanghai',
        })
        const skipped = await skipOccurrence(dataSource, 'user-1', task.id)
        expect(skipped.dueAt).toBe('2026-12-14T10:00:00.000Z')
        const rows: Array<{ state: string }> = await dataSource.query(
            'SELECT state FROM task_occurrences WHERE task_id = ?',
            [task.id],
        )
        expect(rows[0]?.state).toBe('skipped')
    })

    it('重复规则耗尽或结束后不再推进', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, {
            title: '只重复一次',
            dueAt: '2026-12-06T01:00:00.000Z',
            rrule: 'FREQ=DAILY;COUNT=1',
            tz: 'Asia/Shanghai',
        })
        const done = await updateTask(dataSource, 'user-1', task.id, { status: 'done' })
        expect(done.status).toBe('done')
        expect(done.rrule).toBeNull()
        expect(done.nextOccurrenceAt).toBeNull()

        const ended = await createTask(dataSource, 'user-1', defaultListId, {
            title: '结束重复',
            dueAt: '2026-12-06T01:00:00.000Z',
            rrule: 'FREQ=DAILY',
            tz: 'Asia/Shanghai',
        })
        const cleared = await updateTask(dataSource, 'user-1', ended.id, { rrule: null })
        expect(cleared.rrule).toBeNull()
        expect(cleared.nextOccurrenceAt).toBeNull()
    })

    it('拒绝非法重复规则', async () => {
        await expect(createTask(dataSource, 'user-1', defaultListId, {
            title: '非法规则',
            rrule: 'NOT_A_RULE',
        })).rejects.toMatchObject({ statusCode: 400 })
    })

    it('拒绝为他人任务添加步骤', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '私有' })
        await expect(createStep(dataSource, 'user-2', task.id, { title: '越权' }))
            .rejects.toMatchObject({ statusCode: 404 })
    })
})
