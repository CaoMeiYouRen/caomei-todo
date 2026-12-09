import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { listLists } from '../../../server/services/lists'
import { createTask } from '../../../server/services/tasks'
import { buildSnapshot, pullChanges } from '../../../server/services/sync'

let dataSource: DataSource
let listId: string

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    listId = (await listLists(dataSource, 'user-1')).lists[0]!.id
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('任务载荷纯净性', () => {
    it('快照与 pull 的任务载荷不包含查看者角色', async () => {
        const task = await createTask(dataSource, 'user-1', listId, { title: '纯净载荷' })
        const snapshot = await buildSnapshot(dataSource, 'user-1')
        const fromSnapshot = snapshot.tasks.find((item) => item.id === task.id)
        expect(fromSnapshot).toBeTruthy()
        expect('role' in (fromSnapshot ?? {})).toBe(false)

        const changes = (await pullChanges(dataSource, 'user-1', 0, 500)).changes
        const taskChange = changes.find((change) => change.entity === 'task' && change.entityId === task.id)
        expect(taskChange).toBeTruthy()
        expect('role' in ((taskChange?.payload ?? {}) as Record<string, unknown>)).toBe(false)
    })
})
