import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { afterAll, describe, expect, it } from 'vitest'
import { createDataSource } from '../../server/database'
import { listTasks } from '../../server/services/tasks'

const COUNT = 1000
const RUNS = 20

function percentile(values: number[], ratio: number): number {
    const sorted = [...values].sort((left, right) => left - right)
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))] ?? 0
}

describe('1000 条任务基准', () => {
    const dataSource = createDataSource('sqlite://:memory:')

    afterAll(async () => {
        await dataSource.destroy()
    })

    it('列表查询与载荷可复现', async () => {
        await dataSource.initialize()
        await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
        await dataSource.runMigrations()
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['bench-user'])
        const now = new Date().toISOString()
        await dataSource.query(
            `INSERT INTO lists (id, owner_id, group_id, name, color, icon, sort_order, sort_mode, version, created_at, updated_at, deleted_at)
             VALUES (?, ?, NULL, ?, NULL, NULL, 1024, 'manual', 0, ?, ?, NULL)`,
            ['bench-list', 'bench-user', '基准列表', now, now],
        )
        await dataSource.transaction(async (manager) => {
            for (let index = 0; index < COUNT; index += 1) {
                const done = index % 4 === 0
                await manager.query(
                    `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz, scheduled_start, scheduled_end,
                                        tz, rrule, rrule_dtstart, next_occurrence_at, my_day_on, assignee_type, assignee_id,
                                        sort_order, version, created_at, updated_at, completed_at, source_uid, deleted_at)
                     VALUES (?, ?, ?, NULL, ?, ?, ?, 'UTC', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, 0, ?, ?, ?, NULL, NULL)`,
                    [
                        `bench-task-${String(index).padStart(4, '0')}`,
                        'bench-list',
                        `基准任务 ${index + 1}`,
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

        const timings: number[] = []
        let payloadBytes = 0
        let rows = 0
        for (let run = 0; run < RUNS; run += 1) {
            const start = performance.now()
            const tasks = await listTasks(dataSource, 'bench-user', 'bench-list')
            timings.push(performance.now() - start)
            rows = tasks.length
            payloadBytes = Buffer.byteLength(JSON.stringify(tasks))
        }
        const result = {
            count: COUNT,
            runs: RUNS,
            rows,
            p50Ms: Number(percentile(timings, 0.5).toFixed(2)),
            p95Ms: Number(percentile(timings, 0.95).toFixed(2)),
            maxMs: Number(Math.max(...timings).toFixed(2)),
            payloadKb: Number((payloadBytes / 1024).toFixed(1)),
            heapUsedMb: Number((process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1)),
            generatedAt: new Date().toISOString(),
        }
        const directory = resolve(process.cwd(), 'artifacts/benchmarks')
        mkdirSync(directory, { recursive: true })
        writeFileSync(resolve(directory, 'tasks-1000-server.json'), JSON.stringify(result, null, 2))
        console.info('BENCHMARK', JSON.stringify(result))

        expect(result.rows).toBe(COUNT)
        expect(result.p95Ms).toBeLessThan(100)
        expect(result.payloadKb).toBeLessThan(2048)
    })
})
