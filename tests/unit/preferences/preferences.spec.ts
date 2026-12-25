import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import {
    getTaskInsertPosition,
    getUserSettings,
    updateUserSettings,
} from '../../../server/services/preferences'
import { createTask, listTasks, updateTask } from '../../../server/services/tasks'
import { insertCreatedTask, pinImportantTasks } from '../../../shared/utils/task-order'
import { DEFAULT_USER_SETTINGS } from '../../../shared/types/preferences'
import { userSettingsPatchSchema } from '../../../shared/validation/preferences'

let dataSource: DataSource

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('常规偏好存储', () => {
    it('没有记录时返回默认值', async () => {
        expect(await getUserSettings(dataSource, 'user-1')).toEqual(DEFAULT_USER_SETTINGS)
    })

    it('写入白名单键后返回合并结果，重复写入只保留一行', async () => {
        const first = await updateUserSettings(dataSource, 'user-1', { addToTop: false, weekStartsOn: 'sunday' })
        expect(first.addToTop).toBe(false)
        expect(first.weekStartsOn).toBe('sunday')
        expect(first.pinImportant).toBe(DEFAULT_USER_SETTINGS.pinImportant)

        await updateUserSettings(dataSource, 'user-1', { addToTop: true })
        const rows: Array<{ key: string, value: string }> = await dataSource.query(
            'SELECT key, value FROM user_preferences WHERE user_id = ? ORDER BY key',
            ['user-1'],
        )
        expect(rows).toEqual([
            { key: 'settings.addToTop', value: '1' },
            { key: 'settings.weekStartsOn', value: 'sunday' },
        ])
    })

    it('不覆盖 share_notifications 既有键', async () => {
        await dataSource.query(
            'INSERT INTO user_preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)',
            ['user-1', 'share_notifications', '0', '2026-12-09T00:00:00.000Z'],
        )
        await updateUserSettings(dataSource, 'user-1', { confirmDelete: false })
        const rows: Array<{ value: string }> = await dataSource.query(
            'SELECT value FROM user_preferences WHERE user_id = ? AND key = ?',
            ['user-1', 'share_notifications'],
        )
        expect(rows[0]?.value).toBe('0')
    })

    it('非法存储值回退默认', async () => {
        await dataSource.query(
            'INSERT INTO user_preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)',
            ['user-1', 'settings.weekStartsOn', 'friday', '2026-12-09T00:00:00.000Z'],
        )
        await dataSource.query(
            'INSERT INTO user_preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)',
            ['user-1', 'settings.addToTop', 'yes', '2026-12-09T00:00:00.000Z'],
        )
        const settings = await getUserSettings(dataSource, 'user-1')
        expect(settings.weekStartsOn).toBe('monday')
        expect(settings.addToTop).toBe(true)
    })

    it('用户之间互不影响', async () => {
        await updateUserSettings(dataSource, 'user-1', { addToTop: false })
        expect((await getUserSettings(dataSource, 'user-2')).addToTop).toBe(true)
    })
})

describe('顶部添加顺序', () => {
    it('开启时插入未完成任务最前，关闭时追加末尾', async () => {
        const list = await createList(dataSource, 'user-1', { name: '顺序' })
        const first = await createTask(dataSource, 'user-1', list.id, { title: '第一条' })
        const second = await createTask(dataSource, 'user-1', list.id, { title: '第二条' })

        let ordered = await listTasks(dataSource, 'user-1', list.id)
        expect(ordered.map((task) => task.title)).toEqual(['第二条', '第一条'])

        await updateUserSettings(dataSource, 'user-1', { addToTop: false })
        await createTask(dataSource, 'user-1', list.id, { title: '第三条' })

        ordered = await listTasks(dataSource, 'user-1', list.id)
        expect(ordered.map((task) => task.title)).toEqual(['第二条', '第一条', '第三条'])
        expect(ordered[0]?.id).toBe(second.id)
        expect(ordered[1]?.id).toBe(first.id)
        expect(ordered[2]?.title).toBe('第三条')
    })

    it('完成的任务不影响顶部插入位置', async () => {
        const list = await createList(dataSource, 'user-1', { name: '完成态' })
        const first = await createTask(dataSource, 'user-1', list.id, { title: '第一条' })
        await createTask(dataSource, 'user-1', list.id, { title: '第二条' })
        await updateTask(dataSource, 'user-1', first.id, { status: 'done' })
        await createTask(dataSource, 'user-1', list.id, { title: '第三条' })

        const ordered = await listTasks(dataSource, 'user-1', list.id)
        const incomplete = ordered.filter((task) => task.status !== 'done').map((task) => task.title)
        expect(incomplete).toEqual(['第三条', '第二条'])
    })

    it('读取插入位置时按用户隔离', async () => {
        expect(await getTaskInsertPosition(dataSource, 'user-1')).toEqual({ addToTop: true })
        await updateUserSettings(dataSource, 'user-1', { addToTop: false })
        expect(await getTaskInsertPosition(dataSource, 'user-1')).toEqual({ addToTop: false })
        expect(await getTaskInsertPosition(dataSource, 'user-2')).toEqual({ addToTop: true })
    })
})

describe('常规偏好校验', () => {
    it('拒绝未知 key 与错误类型', () => {
        expect(userSettingsPatchSchema.safeParse({ unknown: true }).success).toBe(false)
        expect(userSettingsPatchSchema.safeParse({ addToTop: 'yes' }).success).toBe(false)
        expect(userSettingsPatchSchema.safeParse({ weekStartsOn: 'friday' }).success).toBe(false)
        expect(userSettingsPatchSchema.safeParse({ addToTop: false, weekStartsOn: 'sunday' }).success).toBe(true)
    })
})

describe('新建任务插入位置', () => {
    it('开启时置于数组最前，关闭时追加末尾', () => {
        const tasks = [{ id: 'a' }, { id: 'b' }]
        expect(insertCreatedTask(tasks, { id: 'c' }, true).map((task) => task.id)).toEqual(['c', 'a', 'b'])
        expect(insertCreatedTask(tasks, { id: 'c' }, false).map((task) => task.id)).toEqual(['a', 'b', 'c'])
        expect(tasks.map((task) => task.id)).toEqual(['a', 'b'])
    })

    it('同 id 已存在时替换旧项且不产生重复', () => {
        const tasks = [{ id: 'a', title: 'A' }, { id: 'b', title: '旧' }]
        expect(insertCreatedTask(tasks, { id: 'b', title: '新' }, true)).toEqual([
            { id: 'b', title: '新' },
            { id: 'a', title: 'A' },
        ])
        expect(insertCreatedTask(tasks, { id: 'b', title: '新' }, false)).toEqual([
            { id: 'a', title: 'A' },
            { id: 'b', title: '新' },
        ])
        expect(tasks.map((task) => task.title)).toEqual(['A', '旧'])
    })
})

describe('星标置顶', () => {
    it('稳定分组，关闭时保持原顺序', () => {
        const tasks = [
            { id: 'a', importance: 0 },
            { id: 'b', importance: 1 },
            { id: 'c', importance: 0 },
            { id: 'd', importance: 1 },
        ]
        expect(pinImportantTasks(tasks, false).map((task) => task.id)).toEqual(['a', 'b', 'c', 'd'])
        expect(pinImportantTasks(tasks, true).map((task) => task.id)).toEqual(['b', 'd', 'a', 'c'])
    })
})
