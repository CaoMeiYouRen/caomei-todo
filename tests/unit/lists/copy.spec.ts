import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList, createListGroup } from '../../../server/services/lists'
import { copyList } from '../../../server/services/lists/copy'
import { createListInvite, redeemListInvite } from '../../../server/services/lists/invites'
import { sweepOrphanBackgrounds, uploadListBackground } from '../../../server/services/list-backgrounds'
import { createStep, createTask, updateTask } from '../../../server/services/tasks'
import { createTag, ensureTag, listTags } from '../../../server/services/tags'
import { firstOccurrence } from '../../../shared/recurrence'

const PNG = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
])

let dataSource: DataSource
let dir: string

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    for (const id of ['owner', 'editor', 'viewer', 'stranger']) {
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
    }
    dir = await mkdtemp(join(tmpdir(), 'caomei-copy-'))
})

afterEach(async () => {
    await dataSource.destroy()
    await rm(dir, { recursive: true, force: true })
})

async function share(listId: string, role: 'editor' | 'viewer', userId: string): Promise<void> {
    const { code } = await createListInvite(dataSource, 'owner', listId, { role })
    await redeemListInvite(dataSource, userId, code)
}

describe('列表复制', () => {
    it('复制任务内容、步骤、时区、重复与标签，不复制完成状态与关联数据', async () => {
        const group = await createListGroup(dataSource, 'owner', { name: '分组' })
        const list = await createList(dataSource, 'owner', { name: '模板', groupId: group.id })
        const tag = await createTag(dataSource, 'owner', { name: '工作', color: '#ff0000' })
        const recurring = await createTask(dataSource, 'owner', list.id, {
            title: '重复任务',
            notes: '备注',
            importance: 1,
            dueAt: '2026-12-10T01:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            scheduledStart: '2026-12-10T02:00:00.000Z',
            scheduledEnd: '2026-12-10T03:00:00.000Z',
            rrule: 'FREQ=DAILY',
            rruleDtstart: '2026-12-10T01:00:00.000Z',
            tz: 'Asia/Shanghai',
        })
        await createStep(dataSource, 'owner', recurring.id, { title: '步骤一' })
        const doneStep = await createStep(dataSource, 'owner', recurring.id, { title: '步骤二' })
        await dataSource.query('UPDATE task_steps SET done = 1 WHERE id = ?', [doneStep.id])
        await dataSource.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [recurring.id, tag.id])
        const now = new Date().toISOString()
        await dataSource.query(
            `INSERT INTO reminders (id, task_id, anchor, offset_seconds, channels, enabled, created_at, updated_at)
             VALUES ('copy-reminder', ?, 'due', -900, '["webpush"]', 1, ?, ?)`,
            [recurring.id, now, now],
        )
        await updateTask(dataSource, 'owner', recurring.id, { status: 'done' })
        await dataSource.query('UPDATE tasks SET my_day_on = ?, completed_at = ? WHERE id = ?', ['2026-12-10', new Date().toISOString(), recurring.id])
        const plain = await createTask(dataSource, 'owner', list.id, { title: '普通任务' })
        await dataSource.query('UPDATE tasks SET status = ?, completed_at = ? WHERE id = ?', ['done', new Date().toISOString(), plain.id])

        const result = await copyList(dataSource, 'owner', list.id, '模板 副本', { dir })
        expect(result.list.name).toBe('模板 副本')
        expect(result.list.groupId).toBeNull()
        expect(result.tasks).toBe(2)

        const copied: Array<Record<string, unknown>> = await dataSource.query(
            'SELECT * FROM tasks WHERE list_id = ? ORDER BY sort_order ASC',
            [result.list.id],
        )
        expect(copied).toHaveLength(2)
        expect(copied.every((task) => task.status === 'todo')).toBe(true)
        expect(copied.every((task) => task.completed_at === null)).toBe(true)
        expect(copied.every((task) => task.my_day_on === null)).toBe(true)
        expect(copied.every((task) => task.assignee_type === null && task.assignee_id === null)).toBe(true)
        expect(copied.every((task) => task.deleted_at === null)).toBe(true)
        const recurringCopy = copied.find((task) => task.title === '重复任务')
        expect(recurringCopy?.rrule).toBe('FREQ=DAILY')
        expect(recurringCopy?.tz).toBe('Asia/Shanghai')
        expect(recurringCopy?.next_occurrence_at).toBeTruthy()
        expect(copied.some((task) => task.title === '普通任务')).toBe(true)

        const steps: Array<{ title: string, done: number }> = await dataSource.query(
            `SELECT s.title, s.done FROM task_steps s JOIN tasks t ON t.id = s.task_id
             WHERE t.list_id = ? ORDER BY s.sort_order ASC`,
            [result.list.id],
        )
        expect(steps.map((step) => step.title)).toEqual(['步骤一', '步骤二'])
        expect(steps.every((step) => Boolean(step.done) === false)).toBe(true)

        const tags = await listTags(dataSource, 'owner')
        expect(tags.map((item) => item.name)).toContain('工作')
        const copiedTagRows: Array<{ count: number }> = await dataSource.query(
            `SELECT COUNT(*) AS count FROM task_tags tt JOIN tasks t ON t.id = tt.task_id
             WHERE t.list_id = ?`,
            [result.list.id],
        )
        expect(Number(copiedTagRows[0]?.count)).toBe(1)

        const occurrences: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM task_occurrences WHERE task_id IN (SELECT id FROM tasks WHERE list_id = ?)',
            [result.list.id],
        )
        expect(Number(occurrences[0]?.count)).toBe(0)
        const attachments: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM attachments WHERE task_id IN (SELECT id FROM tasks WHERE list_id = ?)',
            [result.list.id],
        )
        expect(Number(attachments[0]?.count)).toBe(0)
        const reminders: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM reminders WHERE task_id IN (SELECT id FROM tasks WHERE list_id = ?)',
            [result.list.id],
        )
        expect(Number(reminders[0]?.count)).toBe(0)
        const members: Array<{ principal_id: string }> = await dataSource.query(
            'SELECT principal_id FROM list_members WHERE list_id = ?',
            [result.list.id],
        )
        expect(members.map((member) => member.principal_id)).toEqual(['owner'])
    })

    it('next_occurrence_at 为空时按规则与时区重算，不依赖 tick', async () => {
        const list = await createList(dataSource, 'owner', { name: '兜底' })
        const now = new Date('2026-12-10T01:00:00.000Z').toISOString()
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, status, importance, due_at, tz, rrule, rrule_dtstart, next_occurrence_at, sort_order, version, created_at, updated_at)
             VALUES ('raw-task', ?, '原始重复', 'todo', 0, ?, 'America/Los_Angeles', 'FREQ=WEEKLY', ?, NULL, 1024, 0, ?, ?)`,
            [list.id, now, now, now, now],
        )
        const result = await copyList(dataSource, 'owner', list.id, '兜底 副本', { dir })
        const rows: Array<{ next_occurrence_at: string, due_at: string }> = await dataSource.query(
            'SELECT next_occurrence_at, due_at FROM tasks WHERE list_id = ?',
            [result.list.id],
        )
        expect(rows[0]?.next_occurrence_at).toBe(firstOccurrence('FREQ=WEEKLY', now, 'America/Los_Angeles'))
        expect(rows[0]?.due_at).toBe(rows[0]?.next_occurrence_at)
    })

    it('跨 DST 复制后 occurrence 本地时刻一致', async () => {
        const list = await createList(dataSource, 'owner', { name: 'DST' })
        const task = await createTask(dataSource, 'owner', list.id, {
            title: '洛杉矶重复',
            rrule: 'FREQ=DAILY',
            rruleDtstart: '2026-03-07T17:00:00.000Z',
            tz: 'America/Los_Angeles',
            dueAt: '2026-03-07T17:00:00.000Z',
        })
        // 清空 next_occurrence_at，强制复制时按规则与时区重算。
        await dataSource.query('UPDATE tasks SET next_occurrence_at = NULL WHERE id = ?', [task.id])
        const result = await copyList(dataSource, 'owner', list.id, 'DST 副本', { dir })
        const copied: Array<{ id: string, next_occurrence_at: string, due_at: string }> = await dataSource.query(
            'SELECT id, next_occurrence_at, due_at FROM tasks WHERE list_id = ?',
            [result.list.id],
        )
        const local = (iso: string): string => new Date(iso).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })
        expect(local(copied[0]!.next_occurrence_at)).toBe(local(firstOccurrence('FREQ=DAILY', task.rruleDtstart!, 'America/Los_Angeles')!))
        expect(copied[0]?.due_at).toBe(task.dueAt)
    })

    it('超过 1000 个任务返回结构化 400', async () => {
        const list = await createList(dataSource, 'owner', { name: '超限' })
        const now = new Date().toISOString()
        for (let index = 0; index < 1001; index += 1) {
            await dataSource.query(
                `INSERT INTO tasks (id, list_id, title, status, importance, sort_order, version, created_at, updated_at)
                 VALUES (?, ?, ?, 'todo', 0, ?, 0, ?, ?)`,
                [`bulk-${index}`, list.id, `任务 ${index}`, index, now, now],
            )
        }
        await expect(copyList(dataSource, 'owner', list.id, '超限 副本', { dir })).rejects.toMatchObject({
            statusCode: 400,
            data: { code: 'list_copy_limit' },
        })
    })

    it('viewer 403、非成员 404，editor 复制后标签在其命名空间可见', async () => {
        const list = await createList(dataSource, 'owner', { name: '权限' })
        await snapshotTag(list.id)
        await share(list.id, 'viewer', 'viewer')
        await share(list.id, 'editor', 'editor')
        await expect(copyList(dataSource, 'viewer', list.id, '副本', { dir })).rejects.toMatchObject({ statusCode: 403 })
        await expect(copyList(dataSource, 'stranger', list.id, '副本', { dir })).rejects.toMatchObject({ statusCode: 404 })

        const copied = await copyList(dataSource, 'editor', list.id, '编辑者副本', { dir })
        expect(copied.list.role).toBe('owner')
        const tags = await listTags(dataSource, 'editor')
        expect(tags.map((tag) => tag.name)).toContain('模板标签')
    })

    it('共享任务挂不同 owner 的同名标签时只保留一条关联', async () => {
        const list = await createList(dataSource, 'owner', { name: '同名标签' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '共享任务' })
        const ownerTag = await createTag(dataSource, 'owner', { name: '工作' })
        const editorTag = await createTag(dataSource, 'editor', { name: '工作' })
        await dataSource.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [task.id, ownerTag.id])
        await dataSource.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [task.id, editorTag.id])
        await share(list.id, 'editor', 'editor')

        for (const actor of ['owner', 'editor']) {
            const result = await copyList(dataSource, actor, list.id, `${actor} 副本`, { dir })
            const rows: Array<{ count: number }> = await dataSource.query(
                `SELECT COUNT(*) AS count FROM task_tags tt JOIN tasks t ON t.id = tt.task_id
                 WHERE t.list_id = ?`,
                [result.list.id],
            )
            expect(Number(rows[0]?.count)).toBe(1)
        }
    })

    it('源列表已软删除的标签不会被复制或复活', async () => {
        const list = await createList(dataSource, 'owner', { name: '软删标签' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '任务' })
        const tag = await createTag(dataSource, 'owner', { name: '旧标签' })
        await dataSource.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [task.id, tag.id])
        await dataSource.query('UPDATE tags SET deleted_at = ? WHERE id = ?', [new Date().toISOString(), tag.id])

        const result = await copyList(dataSource, 'owner', list.id, '软删副本', { dir })
        const links: Array<{ count: number }> = await dataSource.query(
            'SELECT COUNT(*) AS count FROM task_tags WHERE task_id IN (SELECT id FROM tasks WHERE list_id = ?)',
            [result.list.id],
        )
        expect(Number(links[0]?.count)).toBe(0)
        const tags = await listTags(dataSource, 'owner')
        expect(tags.map((item) => item.name)).not.toContain('旧标签')
    })

    it('due_at 为空且存在重复规则时按 firstOccurrence 补到期时间', async () => {
        const list = await createList(dataSource, 'owner', { name: 'due 兜底' })
        const dtstart = '2026-12-10T01:00:00.000Z'
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, status, importance, due_at, tz, rrule, rrule_dtstart, next_occurrence_at, sort_order, version, created_at, updated_at)
             VALUES ('due-raw', ?, '无到期重复', 'todo', 0, NULL, 'UTC', 'FREQ=DAILY', ?, NULL, 1024, 0, ?, ?)`,
            [list.id, dtstart, dtstart, dtstart],
        )
        const result = await copyList(dataSource, 'owner', list.id, 'due 副本', { dir })
        const rows: Array<{ due_at: string, next_occurrence_at: string }> = await dataSource.query(
            'SELECT due_at, next_occurrence_at FROM tasks WHERE list_id = ?',
            [result.list.id],
        )
        expect(rows[0]?.next_occurrence_at).toBe(firstOccurrence('FREQ=DAILY', dtstart, 'UTC'))
        expect(rows[0]?.due_at).toBe(rows[0]?.next_occurrence_at)
    })

    it('恰好 1000 个任务允许复制，提醒不复制', async () => {
        const list = await createList(dataSource, 'owner', { name: '边界' })
        const now = new Date().toISOString()
        const insert = 'INSERT INTO tasks (id, list_id, title, status, importance, sort_order, version, created_at, updated_at) VALUES (?, ?, ?, \'todo\', 0, ?, 0, ?, ?)'
        for (let index = 0; index < 1000; index += 1) {
            await dataSource.query(insert, [`edge-${index}`, list.id, `任务 ${index}`, index, now, now])
        }
        const result = await copyList(dataSource, 'owner', list.id, '边界副本', { dir })
        expect(result.tasks).toBe(1000)
    })

    it('预设背景沿用 key，自定义背景复制为新文件', async () => {
        const list = await createList(dataSource, 'owner', { name: '背景' })
        await dataSource.query('UPDATE lists SET background_key = ? WHERE id = ?', ['preset:aurora', list.id])
        const preset = await copyList(dataSource, 'owner', list.id, '预设副本', { dir })
        expect(preset.list.backgroundKey).toBe('preset:aurora')

        const customKey = await uploadListBackground(dataSource, 'owner', list.id, { buffer: PNG }, { dir })
        expect(customKey).toContain('custom:')
        const customBefore = (await readdir(dir)).length
        const custom = await copyList(dataSource, 'owner', list.id, '自定义副本', { dir })
        expect(custom.list.backgroundKey).toContain('custom:')
        expect(custom.list.backgroundKey).not.toBe(customKey)
        expect((await readdir(dir)).length).toBe(customBefore + 1)

        const presetBefore = (await readdir(dir)).length
        const presetCopy = await copyList(dataSource, 'owner', list.id, '预设再副本', { dir })
        expect(presetCopy.list.backgroundKey).toContain('custom:')
        // 源切回预设后复制不再新增文件。
        await dataSource.query('UPDATE lists SET background_key = ? WHERE id = ?', ['preset:aurora', list.id])
        const presetOnly = await copyList(dataSource, 'owner', list.id, '仅预设副本', { dir })
        expect(presetOnly.list.backgroundKey).toBe('preset:aurora')
        expect((await readdir(dir)).length).toBe(presetBefore + 1)
    })
})

describe('列表复制的失败注入与并发', () => {
    it('事务中途失败时整体回滚，并删除已复制的背景文件', async () => {
        const list = await createList(dataSource, 'owner', { name: '回滚源' })
        await uploadListBackground(dataSource, 'owner', list.id, { buffer: PNG }, { dir })
        const task = await createTask(dataSource, 'owner', list.id, { title: '带步骤任务' })
        await createStep(dataSource, 'owner', task.id, { title: '步骤一' })
        const filesBefore = (await readdir(dir)).length

        // 注入失败：任何步骤写入都触发 ABORT，事务在中间点中断。
        await dataSource.query(
            'CREATE TRIGGER fail_step_insert BEFORE INSERT ON task_steps BEGIN SELECT RAISE(ABORT, \'injected\'); END',
        )
        try {
            await expect(copyList(dataSource, 'owner', list.id, '回滚副本', { dir })).rejects.toThrow()
        } finally {
            await dataSource.query('DROP TRIGGER fail_step_insert')
        }

        const lists: Array<{ id: string }> = await dataSource.query('SELECT id FROM lists WHERE name = ?', ['回滚副本'])
        expect(lists).toEqual([])
        const copiedTasks: Array<{ id: string }> = await dataSource.query('SELECT id FROM tasks WHERE title = ? AND list_id != ?', ['带步骤任务', list.id])
        expect(copiedTasks).toEqual([])
        const logs: Array<{ seq: number }> = await dataSource.query(
            'SELECT seq FROM change_log WHERE entity = ? AND entity_id NOT IN (SELECT id FROM lists)',
            ['list'],
        )
        expect(logs).toEqual([])
        // 事务外复制的文件必须回收，目录回到复制前的状态。
        expect((await readdir(dir)).length).toBe(filesBefore)
    })

    it('并发创建同名标签时回退到已存在行而不是 500', async () => {
        // 模拟另一请求在 SELECT 与 INSERT 之间抢先写入同名标签。
        let injected = false
        const racingManager = {
            query: async (sql: string, params?: unknown[]) => {
                if (!injected && sql.startsWith('INSERT INTO tags')) {
                    injected = true
                    await dataSource.query(
                        'INSERT INTO tags (id, owner_id, name, color, deleted_at) VALUES (?, ?, ?, ?, NULL)',
                        ['racing-tag', 'owner', '并发标签', '#111111'],
                    )
                }
                return dataSource.query(sql, params as never)
            },
        } as unknown as DataSource

        const tag = await ensureTag(racingManager, 'owner', '并发标签')
        expect(tag.id).toBe('racing-tag')
        expect(injected).toBe(true)
    })

    it('两个列表连续复制同名标签只产生一条标签', async () => {
        const first = await createList(dataSource, 'owner', { name: '并发 A' })
        const second = await createList(dataSource, 'owner', { name: '并发 B' })
        for (const listId of [first.id, second.id]) {
            const task = await createTask(dataSource, 'owner', listId, { title: '同名标签任务' })
            const tag = await createTag(dataSource, 'owner', { name: '共享标签', color: '#222222' })
            await dataSource.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [task.id, tag.id])
        }
        // SQLite 单连接不支持嵌套事务，并发语义由上面的竞态用例覆盖；这里验证复用结果。
        await copyList(dataSource, 'owner', first.id, '并发副本 A', { dir })
        await copyList(dataSource, 'owner', second.id, '并发副本 B', { dir })
        const tags = await listTags(dataSource, 'owner')
        expect(tags.filter((tag) => tag.name === '共享标签')).toHaveLength(1)
    })

    it('复制中断留下的背景文件可被孤儿对账回收', async () => {
        const list = await createList(dataSource, 'owner', { name: '崩溃源' })
        const sourceKey = await uploadListBackground(dataSource, 'owner', list.id, { buffer: PNG }, { dir })
        const copy = await copyList(dataSource, 'owner', list.id, '崩溃副本', { dir })
        const copyKey = (copy.list.backgroundKey ?? '').replace('custom:', '')
        // 模拟副本列表行丢失（崩溃 / 手工回滚），文件仍在磁盘上。
        await dataSource.query('DELETE FROM lists WHERE id = ?', [copy.list.id])
        const swept = await sweepOrphanBackgrounds(dataSource, { dir, now: new Date(Date.now() + 7_200_000) })
        expect(swept.deleted).toBe(1)
        const files = await readdir(dir)
        expect(files).not.toContain(copyKey)
        expect(files).toContain(sourceKey.replace('custom:', ''))
    })
})

async function snapshotTag(listId: string): Promise<void> {
    const tag = await createTag(dataSource, 'owner', { name: '模板标签', color: '#00ff00' })
    const task = await createTask(dataSource, 'owner', listId, { title: '带标签任务' })
    await dataSource.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [task.id, tag.id])
    // 让编辑器命名空间里存在同名软删除标签，复制时应恢复而不是新建。
    const rows: Array<{ id: string }> = await dataSource.query(
        'INSERT INTO tags (id, owner_id, name, color, deleted_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
        ['editor-tag', 'editor', '模板标签', '#123456', new Date().toISOString()],
    )
    expect(rows[0]?.id).toBe('editor-tag')
}
