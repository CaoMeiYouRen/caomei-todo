import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createReminder } from '../../../server/services/reminders'
import { runReminderTick } from '../../../server/services/reminders/tick'
import type { FireDispatcher } from '../../../server/services/reminders/types'

const tempDirs: string[] = []

async function createTempDatabase(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'caomei-todo-dual-'))
    tempDirs.push(dir)
    return join(dir, 'dual.sqlite')
}

afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map(async (dir) => {
        await rm(dir, { recursive: true, force: true })
    }))
})

describe('双实例并发 claim', () => {
    it('两个独立连接处理同一批 fire 只投递一次', async () => {
        const database = `sqlite://${await createTempDatabase()}`
        const first = createDataSource(database)
        const second = createDataSource(database)
        await first.initialize()
        await first.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await first.runMigrations()
        await second.initialize()

        const now = new Date().toISOString()
        await first.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
        await first.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-1', 'user-1', '任务', now, now],
        )
        await first.query(
            `INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            ['task-1', 'list-1', '任务', new Date(Date.now() + 60 * 60 * 1000).toISOString(), now, now],
        )
        const reminder = await createReminder(first, 'user-1', 'task-1', {
            anchor: 'due',
            offsetSeconds: -900,
            channels: ['webpush'],
            escalateAfterSeconds: 300,
        })
        await first.query(
            'UPDATE reminder_fires SET fire_at = ? WHERE reminder_id = ?',
            [new Date(Date.now() - 60_000).toISOString(), reminder.id],
        )

        let calls = 0
        const dispatcher: FireDispatcher = async () => {
            calls += 1
            await new Promise((resolve) => setTimeout(resolve, 50))
            return { ok: true }
        }
        const [left, right] = await Promise.all([
            runReminderTick(first, { dispatcher }),
            runReminderTick(second, { dispatcher }),
        ])
        expect(calls).toBe(1)
        expect(left.claimed + right.claimed).toBe(1)
        expect(left.sent + right.sent).toBe(1)

        await first.destroy()
        await second.destroy()
    })
})
