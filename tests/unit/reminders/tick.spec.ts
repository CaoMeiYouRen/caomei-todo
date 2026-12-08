import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createReminder } from '../../../server/services/reminders'
import { runReminderTick } from '../../../server/services/reminders/tick'
import type { FireDispatcher, ReminderFireRow } from '../../../server/services/reminders/types'

let dataSource: DataSource

async function seed(): Promise<void> {
    const now = new Date().toISOString()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query(
        'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['list-1', 'user-1', '任务', now, now],
    )
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, due_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ['task-1', 'list-1', '带提醒的任务', new Date(Date.now() + 60 * 60 * 1000).toISOString(), now, now],
    )
}

async function makeDueFire(): Promise<string> {
    const reminder = await createReminder(dataSource, 'user-1', 'task-1', {
        anchor: 'due',
        offsetSeconds: -900,
        channels: ['webpush'],
        escalateAfterSeconds: 300,
    })
    await dataSource.query(
        'UPDATE reminder_fires SET fire_at = ? WHERE reminder_id = ?',
        [new Date(Date.now() - 60_000).toISOString(), reminder.id],
    )
    return reminder.id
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
})

describe('提醒 tick', () => {
    it('顺带物理清理保留期外的回收站数据', async () => {
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, created_at, updated_at, deleted_at)
             VALUES ('task-old', 'list-1', '旧任务', ?, ?, ?)`,
            ['2000-01-01T00:00:00.000Z', '2000-01-01T00:00:00.000Z', '2000-01-02T00:00:00.000Z'],
        )
        const result = await runReminderTick(dataSource, { dispatcher: async () => ({ ok: true }) })
        expect(result.trashPurged).toBe(1)
        const rows: Array<{ id: string }> = await dataSource.query('SELECT id FROM tasks')
        expect(rows.map((row) => row.id)).toEqual(['task-1'])
        const audits: Array<{ actor_type: string, action: string }> = await dataSource.query(
            'SELECT actor_type, action FROM audit_log WHERE action = \'trash_purge\'',
        )
        expect(audits).toHaveLength(1)
        expect(audits[0]?.actor_type).toBe('system')

        await runReminderTick(dataSource, { dispatcher: async () => ({ ok: true }) })
        const after: Array<{ action: string }> = await dataSource.query(
            'SELECT action FROM audit_log WHERE action = ?',
            ['trash_purge'],
        )
        expect(after).toHaveLength(1)
    })

    it('顺带清理保留期外的软删除附件索引', async () => {
        await dataSource.query(
            `INSERT INTO attachments (id, task_id, filename, mime, size, storage_key, created_at, deleted_at)
             VALUES ('att-old', 'task-1', 'old.bin', 'text/plain', 1, 'old.bin', ?, ?)`,
            ['2000-01-01T00:00:00.000Z', '2000-01-02T00:00:00.000Z'],
        )
        const result = await runReminderTick(dataSource, { dispatcher: async () => ({ ok: true }) })
        expect(result.attachmentsPurged).toBe(1)
        const rows: Array<{ count: number }> = await dataSource.query('SELECT COUNT(*) AS count FROM attachments')
        expect(Number(rows[0]?.count ?? 0)).toBe(0)
    })

    it('顺带清理保留期外的已用邀请码', async () => {
        const now = new Date().toISOString()
        await dataSource.query(
            `INSERT INTO list_invites (id, list_id, code_hash, role, created_by, expires_at, revoked_at, used_at, used_by, created_at, updated_at)
             VALUES ('invite-old', 'list-1', 'hash-old', 'viewer', 'user-1', NULL, NULL, ?, 'user-1', ?, ?)`,
            ['2000-01-02T00:00:00.000Z', '2000-01-01T00:00:00.000Z', now],
        )
        const result = await runReminderTick(dataSource, { dispatcher: async () => ({ ok: true }) })
        expect(result.invitesPurged).toBe(1)
        const rows: Array<{ count: number }> = await dataSource.query('SELECT COUNT(*) AS count FROM list_invites')
        expect(Number(rows[0]?.count ?? 0)).toBe(0)
    })

    it('按 due 扫描、claim 并投递一次', async () => {
        const reminderId = await makeDueFire()
        const delivered: ReminderFireRow[] = []
        const dispatcher: FireDispatcher = async (fire) => {
            delivered.push(fire)
            return { ok: true }
        }
        const result = await runReminderTick(dataSource, { dispatcher })
        expect(result.scanned).toBe(1)
        expect(result.claimed).toBe(1)
        expect(result.sent).toBe(1)
        expect(delivered).toHaveLength(1)
        const rows = await dataSource.query(
            'SELECT state FROM reminder_fires WHERE reminder_id = ?',
            [reminderId],
        ) as Array<{ state: string }>
        expect(rows[0]?.state).toBe('sent')
    })

    it('已发送的 fire 不会在下一轮重复投递', async () => {
        await makeDueFire()
        let calls = 0
        const dispatcher: FireDispatcher = async () => {
            calls += 1
            return { ok: true }
        }
        await runReminderTick(dataSource, { dispatcher })
        const second = await runReminderTick(dataSource, { dispatcher })
        expect(calls).toBe(1)
        expect(second.scanned).toBe(0)
    })

    it('双并发 tick 对同一 fire 只投递一次', async () => {
        await makeDueFire()
        let calls = 0
        const dispatcher: FireDispatcher = async () => {
            calls += 1
            await new Promise((resolve) => setTimeout(resolve, 20))
            return { ok: true }
        }
        const [first, second] = await Promise.all([
            runReminderTick(dataSource, { dispatcher }),
            runReminderTick(dataSource, { dispatcher }),
        ])
        expect(calls).toBe(1)
        expect(first.claimed + second.claimed).toBe(1)
        expect(first.sent + second.sent).toBe(1)
    })

    it('投递失败写入 failed 与 last_error，并安排退避重试', async () => {
        const reminderId = await makeDueFire()
        const result = await runReminderTick(dataSource, {
            dispatcher: async () => ({ ok: false, error: '通道不可用' }),
        })
        expect(result.failed).toBe(1)
        const rows = await dataSource.query(
            'SELECT state, last_error, next_attempt_at FROM reminder_fires WHERE reminder_id = ?',
            [reminderId],
        ) as Array<{ state: string, last_error: string | null, next_attempt_at: string | null }>
        expect(rows[0]?.state).toBe('failed')
        expect(rows[0]?.last_error).toBe('通道不可用')
        expect(rows[0]?.next_attempt_at).not.toBeNull()
    })

    it('到退避时间后重试并成功', async () => {
        const reminderId = await makeDueFire()
        await runReminderTick(dataSource, {
            dispatcher: async () => ({ ok: false, error: '通道不可用' }),
        })
        const rows = await dataSource.query(
            'SELECT next_attempt_at FROM reminder_fires WHERE reminder_id = ?',
            [reminderId],
        ) as Array<{ next_attempt_at: string | null }>
        const retryAt = rows[0]?.next_attempt_at
        expect(retryAt).not.toBeNull()
        const result = await runReminderTick(dataSource, {
            now: new Date(Date.parse(retryAt as string) + 1000),
            dispatcher: async () => ({ ok: true }),
        })
        expect(result.claimed).toBe(1)
        expect(result.sent).toBe(1)
    })

    it('达到最大尝试次数后不再重试', async () => {
        const reminderId = await makeDueFire()
        let now = new Date()
        for (let attempt = 1; attempt <= 3; attempt += 1) {
            await runReminderTick(dataSource, {
                now,
                dispatcher: async () => ({ ok: false, error: '通道不可用' }),
            })
            const rows = await dataSource.query(
                'SELECT attempts, next_attempt_at FROM reminder_fires WHERE reminder_id = ?',
                [reminderId],
            ) as Array<{ attempts: number, next_attempt_at: string | null }>
            expect(rows[0]?.attempts).toBe(attempt)
            if (attempt < 3) {
                expect(rows[0]?.next_attempt_at).not.toBeNull()
                now = new Date(Date.parse(rows[0]?.next_attempt_at as string) + 1000)
            } else {
                expect(rows[0]?.next_attempt_at).toBeNull()
            }
        }
        const final = await runReminderTick(dataSource, {
            now: new Date(Date.now() + 24 * 60 * 60 * 1000),
            dispatcher: async () => ({ ok: true }),
        })
        expect(final.scanned).toBe(0)
    })

    it('不可重试失败不再安排重试', async () => {
        const reminderId = await makeDueFire()
        await runReminderTick(dataSource, {
            dispatcher: async () => ({ ok: false, error: '永久失败', retryable: false }),
        })
        const rows = await dataSource.query(
            'SELECT next_attempt_at FROM reminder_fires WHERE reminder_id = ?',
            [reminderId],
        ) as Array<{ next_attempt_at: string | null }>
        expect(rows[0]?.next_attempt_at).toBeNull()
    })

    it('回收超时的 sending fire 并进入退避', async () => {
        const reminderId = await makeDueFire()
        await dataSource.query(
            'UPDATE reminder_fires SET state = \'sending\', claimed_at = ?, attempts = 1 WHERE reminder_id = ?',
            [new Date(Date.now() - 6 * 60 * 1000).toISOString(), reminderId],
        )
        const result = await runReminderTick(dataSource, {
            dispatcher: async () => ({ ok: true }),
        })
        expect(result.recovered).toBe(1)
        const rows = await dataSource.query(
            'SELECT state, next_attempt_at FROM reminder_fires WHERE reminder_id = ?',
            [reminderId],
        ) as Array<{ state: string, next_attempt_at: string | null }>
        expect(rows[0]?.state).toBe('failed')
        expect(rows[0]?.next_attempt_at).not.toBeNull()
    })

    it('未配置通道时默认投递器标记失败', async () => {
        await makeDueFire()
        const result = await runReminderTick(dataSource)
        expect(result.failed).toBe(1)
    })

    it('超过 24 小时的 pending 标记 skipped，不再补发', async () => {
        const reminderId = await makeDueFire()
        await dataSource.query(
            'UPDATE reminder_fires SET fire_at = ? WHERE reminder_id = ?',
            [new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(), reminderId],
        )
        let calls = 0
        const result = await runReminderTick(dataSource, {
            dispatcher: async () => {
                calls += 1
                return { ok: true }
            },
        })
        expect(result.scanned).toBe(0)
        expect(result.cleaned).toBe(1)
        expect(calls).toBe(0)
        const rows = await dataSource.query(
            'SELECT state FROM reminder_fires WHERE reminder_id = ?',
            [reminderId],
        ) as Array<{ state: string }>
        expect(rows[0]?.state).toBe('skipped')
    })

    it('清理 90 天前的终态 fire', async () => {
        const reminderId = await makeDueFire()
        await dataSource.query(
            'UPDATE reminder_fires SET state = \'sent\', sent_at = ?, fire_at = ? WHERE reminder_id = ?',
            [
                new Date().toISOString(),
                new Date(Date.now() - 91 * 24 * 60 * 60 * 1000).toISOString(),
                reminderId,
            ],
        )
        const result = await runReminderTick(dataSource)
        expect(result.cleaned).toBe(1)
        const rows = await dataSource.query(
            'SELECT id FROM reminder_fires WHERE reminder_id = ?',
            [reminderId],
        )
        expect(rows).toHaveLength(0)
    })

    it('窗口内没有 pending 的重复任务会在 tick 时延窗', async () => {
        const now = new Date(Math.floor(Date.now() / 1000) * 1000)
        const occurrence = new Date(now.getTime() + 60 * 60 * 1000).toISOString()
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, due_at, tz, rrule, rrule_dtstart, next_occurrence_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ['task-2', 'list-1', '重复任务', occurrence, 'Asia/Shanghai', 'FREQ=DAILY', occurrence, occurrence, now.toISOString(), now.toISOString()],
        )
        await dataSource.query(
            `INSERT INTO reminders (id, task_id, anchor, offset_seconds, channels, created_at, updated_at)
             VALUES (?, ?, 'due', 0, '["webpush"]', ?, ?)`,
            ['reminder-2', 'task-2', now.toISOString(), now.toISOString()],
        )
        const result = await runReminderTick(dataSource, {
            now,
            dispatcher: async () => ({ ok: true }),
        })
        expect(result.materialized).toBeGreaterThan(0)
        const rows = await dataSource.query(
            'SELECT fire_at, occurrence_at FROM reminder_fires WHERE reminder_id = ?',
            ['reminder-2'],
        ) as Array<{ fire_at: string, occurrence_at: string }>
        expect(rows[0]?.fire_at).toBe(occurrence)
        expect(rows[0]?.occurrence_at).toBe(occurrence)
    })
})
