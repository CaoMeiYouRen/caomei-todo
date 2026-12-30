import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDataSource } from '../../../server/database'
import { cleanupExpiredChangeLogs } from '../../../server/services/sync/change-log'
import { pullChanges } from '../../../server/services/sync'
import { runReminderTick } from '../../../server/services/reminders/tick'
import {
    CHANGE_LOG_RETENTION_DAYS_DEFAULT,
    CHANGE_LOG_RETENTION_DAYS_MAX,
    CHANGE_LOG_RETENTION_DAYS_MIN,
    parseEnv,
    resolveChangeLogRetentionDays,
} from '../../../shared/validation/env'

const DAY_MS = 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-30T12:00:00.000Z')

let dataSource: DataSource

async function seed(): Promise<void> {
    const now = NOW.toISOString()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['list-1', 'user-1', '任务', now, now],
    )
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ['task-1', 'list-1', '任务', now, now, now],
    )
}

async function insertChangeLog(entityId: string, at: Date): Promise<void> {
    await dataSource.query(
        `INSERT INTO change_log (entity, entity_id, list_id, op, actor_type, actor_id, at, payload)
         VALUES ('task', ?, 'list-1', 'update', 'user', 'user-1', ?, NULL)`,
        [entityId, at.toISOString()],
    )
}

async function seedDueFire(now: Date): Promise<void> {
    const nowIso = now.toISOString()
    await dataSource.query(
        `INSERT INTO reminders (id, task_id, anchor, offset_seconds, channels, escalate_after_seconds, enabled, created_at, updated_at)
         VALUES ('rem-due', 'task-1', 'due', -900, '["webpush"]', 300, 1, ?, ?)`,
        [nowIso, nowIso],
    )
    await dataSource.query(
        `INSERT INTO reminder_fires (id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts)
         VALUES ('fire-due', 'rem-due', 'task-1', '', 'webpush', ?, 'pending', 0)`,
        [new Date(now.getTime() - 60_000).toISOString()],
    )
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seed()
})

afterEach(async () => {
    await dataSource.destroy()
    vi.restoreAllMocks()
})

describe('change_log 保留清理', () => {
    it('按时间清理过期行并保留保留期内与边界行', async () => {
        await insertChangeLog('old-1', new Date(NOW.getTime() - 100 * DAY_MS))
        await insertChangeLog('old-2', new Date(NOW.getTime() - 91 * DAY_MS))
        await insertChangeLog('boundary', new Date(NOW.getTime() - 90 * DAY_MS))
        await insertChangeLog('recent', new Date(NOW.getTime() - 10 * DAY_MS))

        const result = await cleanupExpiredChangeLogs(dataSource, NOW)
        expect(result).toMatchObject({ deleted: 2, retentionDays: 90 })
        expect(result.cutoff).toBe(new Date(NOW.getTime() - 90 * DAY_MS).toISOString())
        const rows: Array<{ entity_id: string }> = await dataSource.query('SELECT entity_id FROM change_log ORDER BY entity_id')
        expect(rows.map((row) => row.entity_id)).toEqual(['boundary', 'recent'])
    })

    it('支持可配置保留天数且低于下限按最短 7 天处理', async () => {
        await insertChangeLog('ten-days', new Date(NOW.getTime() - 10 * DAY_MS))
        await insertChangeLog('three-days', new Date(NOW.getTime() - 3 * DAY_MS))
        const result = await cleanupExpiredChangeLogs(dataSource, NOW, '3')
        expect(result).toMatchObject({ deleted: 1, retentionDays: 7 })
        const rows: Array<{ entity_id: string }> = await dataSource.query('SELECT entity_id FROM change_log')
        expect(rows.map((row) => row.entity_id)).toEqual(['three-days'])
        // 幂等：重复清理不再删除任何行。
        const again = await cleanupExpiredChangeLogs(dataSource, NOW, '3')
        expect(again.deleted).toBe(0)
        expect(again.batches).toBe(0)
    })

    it('分批删除并受 maxBatches 限制，单批事务失败整体回滚', async () => {
        for (let index = 0; index < 5; index += 1) {
            await insertChangeLog(`old-${index}`, new Date(NOW.getTime() - (100 + index) * DAY_MS))
        }
        await insertChangeLog('recent', new Date(NOW.getTime() - DAY_MS))
        const limited = await cleanupExpiredChangeLogs(dataSource, NOW, 90, { batchSize: 2, maxBatches: 1 })
        expect(limited).toMatchObject({ deleted: 2, batches: 1, truncated: true })
        const remaining: Array<{ entity_id: string }> = await dataSource.query('SELECT entity_id FROM change_log ORDER BY entity_id')
        expect(remaining).toHaveLength(4)

        // 第二批失败：前一批的删除必须回滚，事务内不留下部分结果。
        const originalCreate = dataSource.createQueryRunner.bind(dataSource)
        let deleteCalls = 0
        vi.spyOn(dataSource, 'createQueryRunner').mockImplementation(() => {
            const runner = originalCreate()
            const originalQuery = runner.query.bind(runner)
            runner.query = (async (sql: string, parameters?: unknown[], useStructuredResult?: true) => {
                if (typeof sql === 'string' && sql.includes('DELETE FROM change_log')) {
                    deleteCalls += 1
                    if (deleteCalls === 2) {
                        throw new Error('注入：第二批清理失败')
                    }
                }
                return originalQuery(sql, parameters, useStructuredResult as true)
            }) as typeof runner.query
            return runner
        })
        await expect(cleanupExpiredChangeLogs(dataSource, NOW, 90, { batchSize: 2 }))
            .rejects.toThrow('注入：第二批清理失败')
        const afterRollback: Array<{ count: number }> = await dataSource.query('SELECT COUNT(*) AS count FROM change_log')
        expect(Number(afterRollback[0]?.count)).toBe(4)
        vi.restoreAllMocks()

        const completed = await cleanupExpiredChangeLogs(dataSource, NOW, 90, { batchSize: 2 })
        expect(completed).toMatchObject({ deleted: 3, batches: 2, truncated: false })
        const finalRows: Array<{ entity_id: string }> = await dataSource.query('SELECT entity_id FROM change_log')
        expect(finalRows.map((row) => row.entity_id)).toEqual(['recent'])
    })

    it('恰好删满 maxBatches 且无剩余时 truncated 为 false', async () => {
        await insertChangeLog('old-a', new Date(NOW.getTime() - 100 * DAY_MS))
        await insertChangeLog('old-b', new Date(NOW.getTime() - 101 * DAY_MS))
        const result = await cleanupExpiredChangeLogs(dataSource, NOW, 90, { batchSize: 2, maxBatches: 1 })
        expect(result).toMatchObject({ deleted: 2, batches: 1, truncated: false })
        const rows: Array<{ count: number }> = await dataSource.query('SELECT COUNT(*) AS count FROM change_log')
        expect(Number(rows[0]?.count)).toBe(0)
    })

    it('清理最老日志后旧 cursor 返回 410、较新 cursor 仍可增量拉取，且存在 at 索引', async () => {
        await insertChangeLog('old-a', new Date(NOW.getTime() - 100 * DAY_MS))
        await insertChangeLog('old-b', new Date(NOW.getTime() - 101 * DAY_MS))
        await insertChangeLog('recent-a', new Date(NOW.getTime() - DAY_MS))
        await cleanupExpiredChangeLogs(dataSource, NOW, 90)
        const expired = await pullChanges(dataSource, 'user-1', 1, 500).catch((error: unknown) => error)
        expect(expired).toMatchObject({ statusCode: 410 })
        const pulled = await pullChanges(dataSource, 'user-1', 2, 500)
        expect(pulled.changes.map((change) => change.entityId)).toEqual(['recent-a'])
        const indexes: Array<{ name: string }> = await dataSource.query('PRAGMA index_list(change_log)')
        expect(indexes.some((index) => index.name === 'idx_change_log_at')).toBe(true)
    })

    it('环境变量解析：非法值回退默认、下限 / 上限截断、parseEnv 接受合法值', () => {
        expect(resolveChangeLogRetentionDays(undefined)).toBe(CHANGE_LOG_RETENTION_DAYS_DEFAULT)
        expect(resolveChangeLogRetentionDays('')).toBe(CHANGE_LOG_RETENTION_DAYS_DEFAULT)
        expect(resolveChangeLogRetentionDays('abc')).toBe(CHANGE_LOG_RETENTION_DAYS_DEFAULT)
        expect(resolveChangeLogRetentionDays('0')).toBe(CHANGE_LOG_RETENTION_DAYS_DEFAULT)
        expect(resolveChangeLogRetentionDays('1.5')).toBe(CHANGE_LOG_RETENTION_DAYS_DEFAULT)
        expect(resolveChangeLogRetentionDays('3')).toBe(CHANGE_LOG_RETENTION_DAYS_MIN)
        expect(resolveChangeLogRetentionDays('30')).toBe(30)
        expect(resolveChangeLogRetentionDays('99999')).toBe(CHANGE_LOG_RETENTION_DAYS_MAX)

        const base = { SESSION_SECRET: 'x'.repeat(32) }
        expect(parseEnv(base).CHANGE_LOG_RETENTION_DAYS).toBe(CHANGE_LOG_RETENTION_DAYS_DEFAULT)
        expect(parseEnv({ ...base, CHANGE_LOG_RETENTION_DAYS: 'bad' }).CHANGE_LOG_RETENTION_DAYS)
            .toBe(CHANGE_LOG_RETENTION_DAYS_DEFAULT)
        expect(parseEnv({ ...base, CHANGE_LOG_RETENTION_DAYS: '2' }).CHANGE_LOG_RETENTION_DAYS)
            .toBe(CHANGE_LOG_RETENTION_DAYS_MIN)
        expect(parseEnv({ ...base, CHANGE_LOG_RETENTION_DAYS: '45' }).CHANGE_LOG_RETENTION_DAYS).toBe(45)
    })

    it('tick 清理过期日志并写审计，清理失败只告警不阻塞投递', async () => {
        await insertChangeLog('old', new Date(NOW.getTime() - 100 * DAY_MS))
        await seedDueFire(NOW)
        const result = await runReminderTick(dataSource, { now: NOW, dispatcher: async () => ({ ok: true }) })
        expect(result.changeLogsPurged).toBe(1)
        expect(result).toMatchObject({ claimed: 1, sent: 1 })
        const audits: Array<{ action: string, meta: string }> = await dataSource.query(
            'SELECT action, meta FROM audit_log WHERE action = ?',
            ['change_log_purge'],
        )
        expect(audits).toHaveLength(1)
        expect(JSON.parse(audits[0]!.meta)).toMatchObject({ deleted: 1, retentionDays: 90, truncated: false })

        await insertChangeLog('old-2', new Date(NOW.getTime() - 100 * DAY_MS))
        await dataSource.query(
            `UPDATE reminder_fires
             SET state = 'pending', claimed_at = NULL, sent_at = NULL, attempts = 0, next_attempt_at = NULL, last_error = NULL, fire_at = ?
             WHERE id = 'fire-due'`,
            [new Date(NOW.getTime() - 60_000).toISOString()],
        )
        const originalCreate = dataSource.createQueryRunner.bind(dataSource)
        vi.spyOn(dataSource, 'createQueryRunner').mockImplementation(() => {
            const runner = originalCreate()
            const originalQuery = runner.query.bind(runner)
            runner.query = (async (sql: string, parameters?: unknown[], useStructuredResult?: true) => {
                if (typeof sql === 'string' && sql.includes('DELETE FROM change_log')) {
                    throw new Error('注入：change_log 清理失败')
                }
                return originalQuery(sql, parameters, useStructuredResult as true)
            }) as typeof runner.query
            return runner
        })
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const failedCleanup = await runReminderTick(dataSource, { now: NOW, dispatcher: async () => ({ ok: true }) })
        expect(failedCleanup.changeLogsPurged).toBe(0)
        expect(failedCleanup).toMatchObject({ claimed: 1, sent: 1 })
        expect(warn).toHaveBeenCalledWith('[change-log-cleanup] 清理失败', '注入：change_log 清理失败')
        expect(failedCleanup.trashPurged).toBe(0)
        const remainingOld: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM change_log WHERE entity_id = ?',
            ['old-2'],
        )
        expect(Number(remainingOld[0]?.count)).toBe(1)
    })
})
