import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { afterAll, describe, expect, it } from 'vitest'
import { createDataSource } from '../../server/database'
import { resolveListRole } from '../../server/services/lists/permissions'
import { getTask, listTasks } from '../../server/services/tasks'

const COUNT = 1000
const RUNS = 20
const MEMBERS = 4

function percentile(values: number[], ratio: number): number {
    const sorted = [...values].sort((left, right) => left - right)
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))] ?? 0
}

describe('共享列表 2–5 人 / 1000 任务基准', () => {
    const dataSource = createDataSource('sqlite://:memory:')

    afterAll(async () => {
        await dataSource.destroy()
    })

    it('成员查询与权限解析 p95 在预算内', async () => {
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()
        const now = new Date().toISOString()
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['owner'])
        for (let index = 0; index < MEMBERS; index += 1) {
            await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [`member-${index}`])
        }
        await dataSource.query(
            `INSERT INTO lists (id, owner_id, group_id, name, color, icon, sort_order, sort_mode, version, created_at, updated_at, deleted_at)
             VALUES (?, 'owner', NULL, ?, NULL, NULL, 1024, 'manual', 0, ?, ?, NULL)`,
            ['shared-list', '共享基准', now, now],
        )
        await dataSource.query(
            `INSERT INTO list_members (list_id, principal_type, principal_id, role, created_at, updated_at, deleted_at)
             VALUES ('shared-list', 'user', 'owner', 'owner', ?, ?, NULL)`,
            [now, now],
        )
        for (let index = 0; index < MEMBERS; index += 1) {
            await dataSource.query(
                `INSERT INTO list_members (list_id, principal_type, principal_id, role, created_at, updated_at, deleted_at)
                 VALUES ('shared-list', 'user', ?, ?, ?, ?, NULL)`,
                [`member-${index}`, index % 2 === 0 ? 'editor' : 'viewer', now, now],
            )
        }
        await dataSource.transaction(async (manager) => {
            for (let index = 0; index < COUNT; index += 1) {
                const done = index % 4 === 0
                await manager.query(
                    `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz, scheduled_start, scheduled_end,
                                        tz, rrule, rrule_dtstart, next_occurrence_at, my_day_on, assignee_type, assignee_id,
                                        sort_order, version, created_at, updated_at, completed_at, source_uid, deleted_at)
                     VALUES (?, ?, ?, NULL, ?, ?, ?, 'UTC', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, 0, ?, ?, ?, NULL, NULL)`,
                    [
                        `shared-task-${String(index).padStart(4, '0')}`,
                        'shared-list',
                        `共享任务 ${index + 1}`,
                        done ? 'done' : 'todo',
                        index % 10 === 0 ? 1 : 0,
                        new Date(Date.now() + (index % 30) * 86_400_000).toISOString(),
                        (index + 1) * 1024,
                        now,
                        now,
                        done ? now : null,
                    ],
                )
            }
        })

        const listTimings: number[] = []
        const taskTimings: number[] = []
        const roleTimings: number[] = []
        for (let run = 0; run < RUNS; run += 1) {
            let start = performance.now()
            const tasks = await listTasks(dataSource, 'member-0', 'shared-list')
            listTimings.push(performance.now() - start)
            expect(tasks).toHaveLength(COUNT)

            for (const taskId of ['shared-task-0000', 'shared-task-0500', 'shared-task-0999']) {
                start = performance.now()
                await getTask(dataSource, 'member-0', taskId)
                taskTimings.push(performance.now() - start)
            }
            start = performance.now()
            await resolveListRole(dataSource, 'member-0', 'shared-list')
            roleTimings.push(performance.now() - start)
        }

        const result = {
            members: MEMBERS + 1,
            tasks: COUNT,
            runs: RUNS,
            listTasksP95Ms: Number(percentile(listTimings, 0.95).toFixed(2)),
            getTaskP95Ms: Number(percentile(taskTimings, 0.95).toFixed(2)),
            resolveRoleP95Ms: Number(percentile(roleTimings, 0.95).toFixed(2)),
            generatedAt: new Date().toISOString(),
        }
        const directory = resolve(process.cwd(), 'artifacts/benchmarks')
        mkdirSync(directory, { recursive: true })
        writeFileSync(resolve(directory, 'shared-1000-server.json'), JSON.stringify(result, null, 2))
        console.info('SHARED_BENCHMARK', JSON.stringify(result))

        expect(result.listTasksP95Ms).toBeLessThan(300)
        expect(result.getTaskP95Ms).toBeLessThan(50)
        expect(result.resolveRoleP95Ms).toBeLessThan(5)
    })
})
