import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type { DataSource } from 'typeorm'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { importJsonPackage } from '../../../server/services/export/json'
import { restoreDatabase } from '../../../scripts/restore-database.mjs'
import { executeMicrosoftTodoApply } from '../../../server/services/export/mstodo-apply-execute'
import { parseMicrosoftTodoApplyInput } from '../../../shared/migration/microsoft-todo-apply'
import { runApplyMstodoCli, validateBackupTarget } from '../../../scripts/apply-mstodo-import'
import { convertMicrosoftTodo, type MicrosoftTodoRawBundle } from '../../../shared/migration/microsoft-todo'

let root: string
let databasePath: string
let dataSource: DataSource
let previousAttachmentsEnv: string | undefined
let previousBackgroundsEnv: string | undefined
const ownerId = 'owner-1'
const ownerEmail = 'owner@example.com'

function syntheticRaw(): MicrosoftTodoRawBundle {
    return {
        account: 'fixture',
        lists: [
            {
                id: 'list-1',
                displayName: '合成清单',
                tasks: [
                    {
                        id: 'task-1',
                        title: '合成任务一',
                        body: { contentType: 'text', content: '<p>合成备注</p>' },
                        dueDateTime: { dateTime: '2026-12-10T09:00:00.0000000', timeZone: 'China Standard Time' },
                        isReminderOn: true,
                        reminderDateTime: { dateTime: '2026-12-10T08:30:00.0000000', timeZone: 'China Standard Time' },
                        checklistItems: [{ id: 'step-1', displayName: '合成步骤', isChecked: false }],
                        categories: ['合成标签'],
                        hasAttachments: true,
                        attachments: [{ id: 'att-1', name: 'synthetic.txt' }],
                    },
                    { id: 'task-2', title: '合成任务二' },
                ],
            },
        ],
    }
}

function convertedFixture() {
    const local = new Map<string, string>()
    let seed = 0
    return convertMicrosoftTodo(syntheticRaw(), {
        now: new Date('2026-12-24T00:00:00.000Z'),
        account: 'fixture',
        idFactory: (kind, key) => {
            const cached = local.get(key)
            if (cached) {
                return cached
            }
            seed += 1
            const id = `${kind}-${String(seed).padStart(4, '0')}`
            local.set(key, id)
            return id
        },
    })
}

async function writeFixture(outDir: string, result: ReturnType<typeof convertedFixture>): Promise<{
    packagePath: string
    mapPath: string
    remindersPath: string
    warningsPath: string
}> {
    await mkdir(join(outDir, 'normalized'), { recursive: true })
    const packagePath = join(outDir, 'normalized', 'import.json')
    const mapPath = join(outDir, 'import-map.json')
    const remindersPath = join(outDir, 'normalized', 'reminders.json')
    const warningsPath = join(outDir, 'warnings.json')
    await writeFile(packagePath, JSON.stringify(result.package))
    await writeFile(mapPath, JSON.stringify(result.importMap))
    await writeFile(remindersPath, JSON.stringify(result.reminders))
    await writeFile(warningsPath, JSON.stringify(result.warnings))
    return { packagePath, mapPath, remindersPath, warningsPath }
}

function captureIo() {
    const logs: string[] = []
    const errors: string[] = []
    return {
        io: {
            log: (message: string) => logs.push(message),
            error: (message: string) => errors.push(message),
        },
        logs,
        errors,
    }
}

async function runWithPaths(
    paths: Awaited<ReturnType<typeof writeFixture>>,
    extra: string[] = [],
    backupName = 'backup.sqlite',
) {
    const capture = captureIo()
    const backupPath = join(root, backupName)
    const code = await runApplyMstodoCli(
        [
            '--package', paths.packagePath,
            '--import-map', paths.mapPath,
            '--reminders', paths.remindersPath,
            '--warnings', paths.warningsPath,
            '--owner', ownerEmail,
            '--database', `sqlite://${databasePath}`,
            '--backup', backupPath,
            ...extra,
        ],
        capture.io,
        {},
        { now: new Date('2026-12-24T00:00:00.000Z') },
    )
    return { ...capture, code, backupPath }
}

beforeEach(async () => {
    previousAttachmentsEnv = process.env.ATTACHMENTS_DIR
    previousBackgroundsEnv = process.env.LIST_BACKGROUNDS_DIR
    root = await mkdtemp(join(tmpdir(), 'caomei-mstodo-apply-cli-'))
    process.env.ATTACHMENTS_DIR = join(root, 'no-attachments')
    process.env.LIST_BACKGROUNDS_DIR = join(root, 'no-backgrounds')
    databasePath = join(root, 'app.sqlite')
    dataSource = createDataSource(`sqlite://${databasePath}`)
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL, "email" text)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id", "email") VALUES (?, ?)', [ownerId, ownerEmail])
})

afterEach(async () => {
    if (dataSource?.isInitialized) {
        await dataSource.destroy()
    }
    if (previousAttachmentsEnv === undefined) {
        delete process.env.ATTACHMENTS_DIR
    } else {
        process.env.ATTACHMENTS_DIR = previousAttachmentsEnv
    }
    if (previousBackgroundsEnv === undefined) {
        delete process.env.LIST_BACKGROUNDS_DIR
    } else {
        process.env.LIST_BACKGROUNDS_DIR = previousBackgroundsEnv
    }
    await rm(root, { recursive: true, force: true })
})

function fileFingerprint(path: string): string {
    return existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : 'missing'
}

// eslint-disable-next-line max-lines-per-function -- CLI 场景矩阵共享 fixture，集中在同一 describe 便于回归
describe('apply:mstodo 本地预检 CLI', () => {
    it('dry-run 输出 create 计划且不改库 / 不写备份；日志不含任务内容', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const run = await runWithPaths(paths)
        expect(run.code).toBe(0)
        expect(run.errors).toEqual([])
        expect(run.logs.join('\n')).toContain('[dry-run] 导入预检通过')
        expect(run.logs.join('\n')).toContain('清单：create 1 / update 0 / unchanged 0')
        expect(run.logs.join('\n')).toContain('任务：create 2 / update 0 / unchanged 0')
        expect(run.logs.join('\n')).toContain('步骤：create 1 / update 0 / unchanged 0')
        expect(run.logs.join('\n')).toContain('标签：create 1 / update 0 / unchanged 0')
        expect(run.logs.join('\n')).toContain('提醒：create 1 / update 0 / unchanged 0')
        expect(run.logs.join('\n')).toContain('跳过：无效提醒 0 / 附件引用 1')
        expect(run.logs.join('\n')).toContain('警告：共')
        expect(run.logs.join('\n')).not.toContain('合成任务')
        expect(run.logs.join('\n')).not.toContain('合成备注')

        const rows = await dataSource.query('SELECT COUNT(*) AS count FROM tasks') as Array<{ count: number }>
        expect(Number(rows[0]?.count ?? 0)).toBe(0)
        expect(existsSync(run.backupPath)).toBe(false)
        expect(existsSync(`${run.backupPath}.manifest.json`)).toBe(false)
    })

    it('已存在数据时输出 unchanged，DB 内容变化时只标 update', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        await importJsonPackage(dataSource, ownerId, result.package)
        const unchanged = await runWithPaths(paths)
        expect(unchanged.code).toBe(0)
        const unchangedText = unchanged.logs.join('\n')
        expect(unchangedText).toContain('清单：create 0 / update 0 / unchanged 1')
        expect(unchangedText).toContain('任务：create 0 / update 0 / unchanged 2')
        expect(unchangedText).toContain('步骤：create 0 / update 0 / unchanged 1')
        expect(unchangedText).toContain('标签：create 0 / update 0 / unchanged 1')

        const taskId = result.package.tasks[0]!.id
        await dataSource.query('UPDATE tasks SET title = ? WHERE id = ?', ['本地修改标题', taskId])
        const updated = await runWithPaths(paths)
        expect(updated.code).toBe(0)
        const updatedText = updated.logs.join('\n')
        expect(updatedText).toContain('任务：create 0 / update 1 / unchanged 1')
        expect(updatedText).not.toContain('本地修改标题')
        expect(existsSync(updated.backupPath)).toBe(false)
    })

    it('拒绝损坏 / 版本不匹配 import-map 且不改库', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        await writeFile(paths.mapPath, JSON.stringify({ ...result.importMap, version: 2 }))
        const run = await runWithPaths(paths)
        expect(run.code).toBe(1)
        expect(run.errors.join('\n')).toContain('import-map')
        expect(run.errors.join('\n')).toContain('version=1')
        expect(existsSync(run.backupPath)).toBe(false)
        const rows = await dataSource.query('SELECT COUNT(*) AS count FROM lists') as Array<{ count: number }>
        expect(Number(rows[0]?.count ?? 0)).toBe(0)
    })

    it('拒绝已存在的备份目标与跨用户记录（fail-closed）', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const backupPath = join(root, 'backup.sqlite')
        await writeFile(backupPath, 'occupied')
        const occupied = await runWithPaths(paths)
        expect(occupied.code).toBe(1)
        expect(occupied.errors.join('\n')).toContain('备份目标已存在')

        await importJsonPackage(dataSource, ownerId, result.package)
        await dataSource.query('INSERT INTO "user" ("id", "email") VALUES (?, ?)', ['other-owner', 'other@example.com'])
        await dataSource.query('UPDATE lists SET owner_id = ? WHERE id = ?', ['other-owner', result.package.lists[0]!.id])
        const conflictCapture = captureIo()
        const conflictCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', `sqlite://${databasePath}`, '--backup', join(root, 'conflict.sqlite')],
            conflictCapture.io,
        )
        expect(conflictCode).toBe(1)
        expect(conflictCapture.errors.join('\n')).toContain('不属于当前导入用户')
    })

    it('缺少数据库 / --apply 缺少显式备份或数据库 / 缺失用户均明确失败', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const missingDb = captureIo()
        const missingDbCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', join(root, 'missing.sqlite')],
            missingDb.io,
        )
        expect(missingDbCode).toBe(1)
        expect(missingDb.errors.join('\n')).toContain('数据库文件不存在')
        expect(existsSync(join(root, 'missing.sqlite'))).toBe(false)

        const noBackup = captureIo()
        const noBackupCode = await runApplyMstodoCli(
            ['--apply', '--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', `sqlite://${databasePath}`],
            noBackup.io,
        )
        expect(noBackupCode).toBe(1)
        expect(noBackup.errors.join('\n')).toContain('--apply 需要显式 --backup')

        const noDatabase = captureIo()
        const noDatabaseCode = await runApplyMstodoCli(
            ['--apply', '--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--backup', join(root, 'no-db-backup.sqlite')],
            noDatabase.io,
        )
        expect(noDatabaseCode).toBe(1)
        expect(noDatabase.errors.join('\n')).toContain('--apply 需要显式 --database')

        const dryAndApply = captureIo()
        const dryAndApplyCode = await runApplyMstodoCli(
            ['--apply', '--dry-run', '--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', `sqlite://${databasePath}`, '--backup', join(root, 'conflict-flags.sqlite')],
            dryAndApply.io,
        )
        expect(dryAndApplyCode).toBe(1)
        expect(dryAndApply.errors.join('\n')).toContain('--apply 与 --dry-run 不能同时使用')

        const pruneUnconfirmed = captureIo()
        const pruneUnconfirmedCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', `sqlite://${databasePath}`, '--backup', join(root, 'prune-unconfirmed.sqlite'), '--prune'],
            pruneUnconfirmed.io,
        )
        expect(pruneUnconfirmedCode).toBe(1)
        expect(pruneUnconfirmed.errors.join('\n')).toContain('--prune 仅配合 --apply 使用')
        expect(existsSync(join(root, 'prune-unconfirmed.sqlite'))).toBe(false)

        const confirmAlone = captureIo()
        const confirmAloneCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', `sqlite://${databasePath}`, '--backup', join(root, 'confirm-alone.sqlite'), '--confirm-prune'],
            confirmAlone.io,
        )
        expect(confirmAloneCode).toBe(1)
        expect(confirmAlone.errors.join('\n')).toContain('--confirm-prune 需要与 --prune')

        const noOwner = captureIo()
        const noOwnerCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', 'missing@example.com', '--database', `sqlite://${databasePath}`],
            noOwner.io,
        )
        expect(noOwnerCode).toBe(1)
        expect(noOwner.errors.join('\n')).toContain('未找到 --owner 对应的用户')
    })

    it('损坏 JSON 不泄露输入片段（隐私 fail-closed）', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        await writeFile(paths.packagePath, '{"title":"SENSITIVE_SYNTHETIC_CONTENT"')
        const run = await runWithPaths(paths)
        expect(run.code).toBe(1)
        expect(run.errors.join('\n')).toContain('JSON 格式无效')
        expect(run.errors.join('\n')).not.toContain('SENSITIVE_SYNTHETIC_CONTENT')
        expect(existsSync(run.backupPath)).toBe(false)
    })
    it('dry-run 不改写源数据库（WAL 与 DELETE 模式文件哈希 / sidecar 不变）', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const before = {
            db: fileFingerprint(databasePath),
            wal: fileFingerprint(`${databasePath}-wal`),
            shm: fileFingerprint(`${databasePath}-shm`),
            mtime: statSync(databasePath).mtimeMs,
        }
        const walRun = await runWithPaths(paths)
        expect(walRun.code).toBe(0)
        expect(fileFingerprint(databasePath)).toBe(before.db)
        expect(fileFingerprint(`${databasePath}-wal`)).toBe(before.wal)
        expect(fileFingerprint(`${databasePath}-shm`)).toBe(before.shm)
        expect(statSync(databasePath).mtimeMs).toBe(before.mtime)

        const deletePath = join(root, 'delete-mode.sqlite')
        const deleteDataSource = createDataSource(`sqlite://${deletePath}`)
        await deleteDataSource.initialize()
        await deleteDataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL, "email" text)')
        await deleteDataSource.runMigrations()
        await deleteDataSource.query('INSERT INTO "user" ("id", "email") VALUES (?, ?)', [ownerId, ownerEmail])
        await deleteDataSource.destroy()
        const raw = new Database(deletePath)
        raw.pragma('journal_mode = DELETE')
        raw.close()
        for (const suffix of ['-wal', '-shm']) {
            if (existsSync(`${deletePath}${suffix}`)) {
                await rm(`${deletePath}${suffix}`)
            }
        }
        const deleteBefore = { hash: fileFingerprint(deletePath), mtime: statSync(deletePath).mtimeMs }
        const deleteCapture = captureIo()
        const deleteCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerEmail, '--database', deletePath, '--backup', join(root, 'delete-backup.sqlite')],
            deleteCapture.io,
        )
        expect(deleteCode).toBe(0)
        expect(fileFingerprint(deletePath)).toBe(deleteBefore.hash)
        expect(statSync(deletePath).mtimeMs).toBe(deleteBefore.mtime)
        expect(existsSync(`${deletePath}-wal`)).toBe(false)
        expect(existsSync(`${deletePath}-shm`)).toBe(false)
        expect(existsSync(join(root, 'delete-backup.sqlite'))).toBe(false)
    })

    it('显式缺失 reminders / warnings 失败，默认缺失可跳过；备份目标预检拒绝覆盖', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const explicitReminders = await runWithPaths(paths, ['--reminders', join(root, 'missing-reminders.json')])
        expect(explicitReminders.code).toBe(1)
        expect(explicitReminders.errors.join('\n')).toContain('reminders 文件不存在')
        const explicitWarnings = await runWithPaths(paths, ['--warnings', join(root, 'missing-warnings.json')])
        expect(explicitWarnings.code).toBe(1)
        expect(explicitWarnings.errors.join('\n')).toContain('warnings 文件不存在')

        await rm(paths.remindersPath)
        await rm(paths.warningsPath)
        const defaultsCapture = captureIo()
        const defaultsSkipped = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerEmail, '--database', `sqlite://${databasePath}`, '--backup', join(root, 'defaults-backup.sqlite')],
            defaultsCapture.io,
        )
        expect(defaultsSkipped).toBe(0)
        expect(defaultsCapture.logs.join('\n')).toContain('提醒：create 0 / update 0 / unchanged 0')
        expect(defaultsCapture.logs.join('\n')).toContain('跳过：无效提醒 0 / 附件引用 0')

        const target = join(root, 'backup.sqlite')
        expect(validateBackupTarget(databasePath, target)).toBe(target)
        expect(() => validateBackupTarget(databasePath, databasePath)).toThrow(/不能等于源数据库/)
        expect(() => validateBackupTarget(databasePath, `${target}-wal`)).toThrow(/WAL/)
        expect(() => validateBackupTarget(databasePath, `${target}-journal`)).toThrow(/WAL/)
        await writeFile(target, 'occupied')
        expect(() => validateBackupTarget(databasePath, target)).toThrow(/已存在/)
    })

    it('帮助与必填参数校验', async () => {
        const help = captureIo()
        const helpCode = await runApplyMstodoCli(['--help'], help.io)
        expect(helpCode).toBe(0)
        expect(help.logs.join('\n')).toContain('Microsoft To Do 本地导入 CLI')
        expect(help.logs.join('\n')).toContain('--confirm-prune')
        const missing = captureIo()
        const missingCode = await runApplyMstodoCli([], missing.io)
        expect(missingCode).toBe(1)
        expect(missing.errors.join('\n')).toContain('需要 --package')
    })

    it('拒绝跨用户 / 回收站（列表 / 任务 / 步骤 / 标签）与缺表数据库', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        await importJsonPackage(dataSource, ownerId, result.package)
        const softDeleteCases = [
            { table: 'lists', id: result.package.lists[0]!.id },
            { table: 'tasks', id: result.package.tasks[0]!.id },
            { table: 'task_steps', id: result.package.tasks[0]!.steps[0]!.id },
            { table: 'tags', id: result.package.tags[0]!.id },
        ]
        for (const item of softDeleteCases) {
            await dataSource.query(`UPDATE ${item.table} SET deleted_at = ? WHERE id = ?`, [new Date().toISOString(), item.id])
            const capture = captureIo()
            const code = await runApplyMstodoCli(
                ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', `sqlite://${databasePath}`, '--backup', join(root, `deleted-${item.table}.sqlite`)],
                capture.io,
            )
            expect(code, item.table).toBe(1)
            expect(capture.errors.join('\n'), item.table).toContain('回收站')
            await dataSource.query(`UPDATE ${item.table} SET deleted_at = NULL WHERE id = ?`, [item.id])
        }

        const barePath = join(root, 'bare.sqlite')
        const bare = new Database(barePath)
        bare.exec('CREATE TABLE sample (id text)')
        bare.close()
        const bareCapture = captureIo()
        const bareCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', barePath, '--backup', join(root, 'bare-backup.sqlite')],
            bareCapture.io,
        )
        expect(bareCode).toBe(1)
        expect(bareCapture.errors.join('\n')).toContain('缺少必要表')
        expect(existsSync(join(root, 'bare-backup.sqlite'))).toBe(false)
    })

    it('默认路径推导、owner ID 解析、备份父路径与 sidecar 冲突校验', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const defaults = captureIo()
        const defaultsCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--owner', ownerId, '--database', `sqlite://${databasePath}`, '--backup', join(root, 'defaults-backup.sqlite')],
            defaults.io,
        )
        expect(defaultsCode).toBe(0)
        expect(defaults.logs.join('\n')).toContain('提醒：create 1 / update 0 / unchanged 0')
        expect(defaults.logs.join('\n')).toContain('跳过：无效提醒 0 / 附件引用 1')
        expect(defaults.logs.join('\n')).toContain('警告：共')

        const fileParent = join(root, 'not-a-dir')
        await writeFile(fileParent, 'x')
        const badParent = captureIo()
        const badParentCode = await runApplyMstodoCli(
            ['--package', paths.packagePath, '--import-map', paths.mapPath, '--owner', ownerId, '--database', `sqlite://${databasePath}`, '--backup', join(fileParent, 'backup.sqlite')],
            badParent.io,
        )
        expect(badParentCode).toBe(1)
        expect(badParent.errors.join('\n')).toContain('备份目标父路径不可用')

        const base = join(root, 'sidecar-backup.sqlite')
        const backupSource = `${databasePath}`
        for (const suffix of ['.manifest.json', '.attachments', '.backgrounds', '.report.json']) {
            const target = base
            const sidecar = `${target}${suffix}`
            await writeFile(sidecar, 'x')
            expect(() => validateBackupTarget(backupSource, target), suffix).toThrow(/已存在/)
            await rm(sidecar)
        }
        const unwritableChecked = validateBackupTarget(backupSource, join(root, 'final-backup.sqlite'))
        expect(unwritableChecked).toBe(join(root, 'final-backup.sqlite'))
    })

    it('--apply 先备份后写入；重复运行幂等、源变更只 update 且日志不含任务内容', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const first = await runWithPaths(paths, ['--apply'], 'apply-1.sqlite')
        expect(first.code).toBe(0)
        expect(first.errors).toEqual([])
        expect(first.logs.join('\n')).toContain('[apply] 导入完成')
        expect(first.logs.join('\n')).toContain('提醒：create 1 / update 0 / unchanged 0')
        expect(first.logs.join('\n')).toContain('跳过：无效提醒 0 / 附件引用 1')
        expect(first.logs.join('\n')).not.toContain('合成任务')
        expect(first.logs.join('\n')).not.toContain('合成备注')
        expect(existsSync(first.backupPath)).toBe(true)
        expect(existsSync(`${first.backupPath}.manifest.json`)).toBe(true)
        expect(existsSync(`${first.backupPath}.report.json`)).toBe(true)
        const report = JSON.parse(readFileSync(`${first.backupPath}.report.json`, 'utf8'))
        expect(report.status).toBe('applied')
        expect(report.attachmentsDownloaded).toBe(0)
        expect(report.counts.tasks).toEqual({ create: 2, update: 0, unchanged: 0 })
        expect(report.counts.reminders).toEqual({ create: 1, update: 0, unchanged: 0 })
        expect(JSON.stringify(report)).not.toContain('合成任务')
        expect(JSON.stringify(report)).not.toContain('合成备注')

        const counts = await dataSource.query(
            `SELECT (SELECT COUNT(*) FROM lists) AS lists, (SELECT COUNT(*) FROM tasks) AS tasks,
                    (SELECT COUNT(*) FROM task_steps) AS steps, (SELECT COUNT(*) FROM tags) AS tags,
                    (SELECT COUNT(*) FROM reminders) AS reminders, (SELECT COUNT(*) FROM attachments) AS attachments`,
        ) as Array<Record<string, number>>
        expect(counts[0]).toEqual({ lists: 1, tasks: 2, steps: 1, tags: 1, reminders: 1, attachments: 0 })
        const reminderRows = await dataSource.query(
            'SELECT anchor, absolute_at AS absoluteAt, channels, enabled, escalate_after_seconds AS escalateAfterSeconds FROM reminders',
        ) as Array<Record<string, unknown>>
        expect(reminderRows[0]).toEqual({
            anchor: 'absolute',
            absoluteAt: result.reminders[0]!.absoluteAt,
            channels: JSON.stringify(['webpush']),
            enabled: 1,
            escalateAfterSeconds: 300,
        })

        const second = await runWithPaths(paths, ['--apply'], 'apply-2.sqlite')
        expect(second.code).toBe(0)
        const secondText = second.logs.join('\n')
        expect(secondText).toContain('清单：create 0 / update 0 / unchanged 1')
        expect(secondText).toContain('任务：create 0 / update 0 / unchanged 2')
        expect(secondText).toContain('步骤：create 0 / update 0 / unchanged 1')
        expect(secondText).toContain('标签：create 0 / update 0 / unchanged 1')
        expect(secondText).toContain('提醒：create 0 / update 0 / unchanged 1')
        expect(secondText).not.toContain('合成任务')

        const changedPackage = structuredClone(result.package)
        changedPackage.lists[0]!.name = '合成清单（更新）'
        changedPackage.tags[0]!.name = '合成标签（更新）'
        changedPackage.tasks[0]!.title = '合成任务一（更新）'
        changedPackage.tasks[0]!.steps[0]!.title = '合成步骤（更新）'
        changedPackage.tasks[0]!.steps[0]!.done = true
        changedPackage.tasks[0]!.tags = []
        await writeFile(paths.packagePath, JSON.stringify(changedPackage))
        const third = await runWithPaths(paths, ['--apply'], 'apply-3.sqlite')
        expect(third.code).toBe(0)
        const thirdText = third.logs.join('\n')
        expect(thirdText).toContain('清单：create 0 / update 1 / unchanged 0')
        expect(thirdText).toContain('任务：create 0 / update 1 / unchanged 1')
        expect(thirdText).toContain('步骤：create 0 / update 1 / unchanged 0')
        expect(thirdText).toContain('标签：create 0 / update 1 / unchanged 0')
        expect(thirdText).not.toContain('合成任务一（更新）')
        expect(thirdText).not.toContain('合成清单（更新）')
        expect(thirdText).not.toContain('合成步骤（更新）')
        const updatedRows = await dataSource.query(
            'SELECT id, title, version FROM tasks ORDER BY id ASC',
        ) as Array<{ id: string, title: string, version: number }>
        const changedTask = updatedRows.find((row) => row.id === changedPackage.tasks[0]!.id)
        const untouchedTask = updatedRows.find((row) => row.id === changedPackage.tasks[1]!.id)
        expect(changedTask?.title).toBe('合成任务一（更新）')
        expect(changedTask?.version).toBe(1)
        expect(untouchedTask?.version).toBe(0)
        expect((await dataSource.query('SELECT name FROM lists WHERE id = ?', [changedPackage.lists[0]!.id]) as Array<{ name: string }>)[0]?.name).toBe('合成清单（更新）')
        expect((await dataSource.query('SELECT name FROM tags WHERE id = ?', [changedPackage.tags[0]!.id]) as Array<{ name: string }>)[0]?.name).toBe('合成标签（更新）')
        expect((await dataSource.query('SELECT title, done FROM task_steps WHERE id = ?', [changedPackage.tasks[0]!.steps[0]!.id]) as Array<{ title: string, done: number }>)[0]).toEqual({ title: '合成步骤（更新）', done: 1 })
        expect((await dataSource.query('SELECT COUNT(*) AS count FROM task_tags WHERE task_id = ?', [changedPackage.tasks[0]!.id]) as Array<{ count: number }>)[0]?.count).toBe(0)

        const fourth = await runWithPaths(paths, ['--apply'], 'apply-4.sqlite')
        expect(fourth.code).toBe(0)
        const fourthText = fourth.logs.join('\n')
        expect(fourthText).toContain('清单：create 0 / update 0 / unchanged 1')
        expect(fourthText).toContain('任务：create 0 / update 0 / unchanged 2')
        expect(fourthText).toContain('步骤：create 0 / update 0 / unchanged 1')
        expect(fourthText).toContain('标签：create 0 / update 0 / unchanged 1')
    })

    it('源任务消失默认保留，仅 --prune 且 --confirm-prune 时软删除', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const full = await runWithPaths(paths, ['--apply'], 'full.sqlite')
        expect(full.code).toBe(0)
        const task2 = result.package.tasks[1]!
        const task1 = result.package.tasks[0]!

        const reducedPackage = structuredClone(result.package)
        reducedPackage.tasks = reducedPackage.tasks.filter((task) => task.id !== task2.id)
        await writeFile(paths.packagePath, JSON.stringify(reducedPackage))

        const dry = await runWithPaths(paths, [], 'dry-reduced.sqlite')
        expect(dry.code).toBe(0)
        expect(dry.logs.join('\n')).toContain('源任务：保留 1 条')
        expect(dry.logs.join('\n')).toContain('--prune 需 --confirm-prune')
        expect((await dataSource.query('SELECT deleted_at AS deletedAt FROM tasks WHERE id = ?', [task2.id]) as Array<{ deletedAt: string | null }>)[0]?.deletedAt).toBeNull()

        const unconfirmed = await runWithPaths(paths, ['--apply', '--prune'], 'prune-unconfirmed.sqlite')
        expect(unconfirmed.code).toBe(1)
        expect(unconfirmed.errors.join('\n')).toContain('--confirm-prune')
        expect(existsSync(unconfirmed.backupPath)).toBe(false)
        expect((await dataSource.query('SELECT deleted_at AS deletedAt FROM tasks WHERE id = ?', [task2.id]) as Array<{ deletedAt: string | null }>)[0]?.deletedAt).toBeNull()

        const pruned = await runWithPaths(paths, ['--apply', '--prune', '--confirm-prune'], 'prune-confirmed.sqlite')
        expect(pruned.code).toBe(0)
        expect(pruned.logs.join('\n')).toContain('源任务：软删除 1 条')
        const prunedRows = await dataSource.query(
            'SELECT id, deleted_at AS deletedAt FROM tasks WHERE id IN (?, ?)',
            [task1.id, task2.id],
        ) as Array<{ id: string, deletedAt: string | null }>
        expect(prunedRows.find((row) => row.id === task1.id)?.deletedAt).toBeNull()
        expect(prunedRows.find((row) => row.id === task2.id)?.deletedAt).not.toBeNull()

        const rerun = await runWithPaths(paths, ['--apply', '--prune', '--confirm-prune'], 'prune-rerun.sqlite')
        expect(rerun.code).toBe(0)
        expect(rerun.logs.join('\n')).toContain('源任务：软删除 0 条')
    })

    it('写入失败时事务整体回滚并保留可读报告，不泄露任务内容', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        await dataSource.query(
            'INSERT INTO tags (id, owner_id, name, color, deleted_at) VALUES (?, ?, ?, NULL, NULL)',
            ['existing-tag', ownerId, '合成标签'],
        )
        const failed = await runWithPaths(paths, ['--apply'], 'rollback.sqlite')
        expect(failed.code).toBe(1)
        expect(failed.logs.join('\n')).not.toContain('合成任务')
        expect(failed.errors.join('\n')).not.toContain('合成任务')
        expect(failed.errors.join('\n')).not.toContain('合成备注')
        expect(failed.errors.join('\n')).toContain('事务已回滚')
        expect(existsSync(failed.backupPath)).toBe(true)
        expect(existsSync(`${failed.backupPath}.report.json`)).toBe(true)
        const report = JSON.parse(readFileSync(`${failed.backupPath}.report.json`, 'utf8'))
        expect(report.status).toBe('rolled_back')
        expect(typeof report.error).toBe('string')
        expect(JSON.stringify(report)).not.toContain('合成任务')
        const counts = await dataSource.query(
            `SELECT (SELECT COUNT(*) FROM lists) AS lists, (SELECT COUNT(*) FROM tasks) AS tasks,
                    (SELECT COUNT(*) FROM task_steps) AS steps, (SELECT COUNT(*) FROM reminders) AS reminders,
                    (SELECT COUNT(*) FROM tags) AS tags`,
        ) as Array<Record<string, number>>
        expect(counts[0]).toEqual({ lists: 0, tasks: 0, steps: 0, reminders: 0, tags: 1 })
    })

    it('导入前备份集可恢复到导入前状态，报告与备份均不含任务内容', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const applied = await runWithPaths(paths, ['--apply'], 'restore-source.sqlite')
        expect(applied.code).toBe(0)
        const manifest = JSON.parse(readFileSync(`${applied.backupPath}.manifest.json`, 'utf8'))
        expect(manifest.dbRows).toMatchObject({ lists: 0, tasks: 0, steps: 0, attachments: 0 })
        expect(JSON.stringify(manifest)).not.toContain('合成任务')
        const restoreDir = join(root, 'restore-target')
        await mkdir(restoreDir, { recursive: true })
        const restored = restoreDatabase({ backup: applied.backupPath, to: restoreDir })
        const restoredDb = new Database(restored.database, { readonly: true })
        try {
            const counts = restoredDb.prepare(
                `SELECT (SELECT COUNT(*) FROM lists) AS lists, (SELECT COUNT(*) FROM tasks) AS tasks,
                        (SELECT COUNT(*) FROM reminders) AS reminders`,
            ).get() as { lists: number, tasks: number, reminders: number }
            expect(counts).toEqual({ lists: 0, tasks: 0, reminders: 0 })
        } finally {
            restoredDb.close()
        }
    })

    it('非法提醒写 warning 跳过、有效提醒写入；附件只保留引用警告不下载', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        await writeFile(paths.remindersPath, JSON.stringify([
            { ...result.reminders[0], anchor: 'due' },
            result.reminders[0],
        ]))
        const applied = await runWithPaths(paths, ['--apply'], 'warnings.sqlite')
        expect(applied.code).toBe(0)
        const text = applied.logs.join('\n')
        expect(text).toContain('提醒：create 1 / update 0 / unchanged 0')
        expect(text).toContain('跳过：无效提醒 1 / 附件引用 1')
        expect(text).toContain('附件：未下载内容')
        expect(text).not.toContain('合成任务')
        const counts = await dataSource.query(
            `SELECT (SELECT COUNT(*) FROM reminders) AS reminders, (SELECT COUNT(*) FROM attachments) AS attachments,
                    (SELECT COUNT(*) FROM reminder_fires) AS fires`,
        ) as Array<Record<string, number>>
        expect(counts[0]).toEqual({ reminders: 1, attachments: 0, fires: 0 })
        const report = JSON.parse(readFileSync(`${applied.backupPath}.report.json`, 'utf8'))
        expect(report.counts.skip).toEqual({ reminders: 1, attachments: 1 })
        expect(report.reminderWarnings).toBe(1)
    })

    it('损坏数据库外键 / 孤儿引用在预检时 fail-closed 拒绝', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const raw = new Database(databasePath)
        try {
            raw.pragma('foreign_keys = OFF')
            const now = new Date().toISOString()
            raw.prepare(
                'INSERT INTO tasks (id, list_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ).run('orphan-task', 'missing-list', '合成孤儿', now, now)
        } finally {
            raw.close()
        }
        const orphan = await runWithPaths(paths)
        expect(orphan.code).toBe(1)
        expect(orphan.errors.join('\n')).toContain('外键或孤儿引用')
        expect(existsSync(orphan.backupPath)).toBe(false)
    })

    it('--prune 清理 pending / failed 提醒投递并保留 sent', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const full = await runWithPaths(paths, ['--apply'], 'full-fires.sqlite')
        expect(full.code).toBe(0)
        const task2 = result.package.tasks[1]!
        const reminderId = 'reminder-task2'
        await dataSource.query(
            `INSERT INTO reminders (id, task_id, anchor, offset_seconds, absolute_at, channels, escalate_after_seconds, enabled, created_at, updated_at)
             VALUES (?, ?, 'absolute', NULL, ?, ?, 300, 1, ?, ?)`,
            [reminderId, task2.id, '2027-01-01T00:00:00.000Z', JSON.stringify(['webpush']), new Date().toISOString(), new Date().toISOString()],
        )
        for (const [id, state, occurrence] of [
            ['fire-pending', 'pending', 'occ-pending'],
            ['fire-failed', 'failed', 'occ-failed'],
            ['fire-sent', 'sent', 'occ-sent'],
        ] as const) {
            await dataSource.query(
                `INSERT INTO reminder_fires (id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts)
                 VALUES (?, ?, ?, ?, 'webpush', ?, ?, 0)`,
                [id, reminderId, task2.id, occurrence, '2027-01-01T00:00:00.000Z', state],
            )
        }
        const reducedPackage = structuredClone(result.package)
        reducedPackage.tasks = reducedPackage.tasks.filter((task) => task.id !== task2.id)
        await writeFile(paths.packagePath, JSON.stringify(reducedPackage))
        const pruned = await runWithPaths(paths, ['--apply', '--prune', '--confirm-prune'], 'prune-fires.sqlite')
        expect(pruned.code).toBe(0)
        const fires = await dataSource.query('SELECT id, state FROM reminder_fires WHERE task_id = ? ORDER BY id', [task2.id]) as Array<{ id: string, state: string }>
        expect(fires).toEqual([{ id: 'fire-sent', state: 'sent' }])
    })

    it('--prune 拒绝跨用户映射与来源标识不一致，且不改库 / 不产备份', async () => {
        const result = convertedFixture()
        const paths = await writeFixture(join(root, 'out'), result)
        const full = await runWithPaths(paths, ['--apply'], 'full-prune-guard.sqlite')
        expect(full.code).toBe(0)
        const task2 = result.package.tasks[1]!
        const reducedPackage = structuredClone(result.package)
        reducedPackage.tasks = reducedPackage.tasks.filter((task) => task.id !== task2.id)
        await writeFile(paths.packagePath, JSON.stringify(reducedPackage))

        const originalSourceUid = (await dataSource.query('SELECT source_uid AS sourceUid FROM tasks WHERE id = ?', [task2.id]) as Array<{ sourceUid: string | null }>)[0]?.sourceUid
        expect(originalSourceUid).toBeTruthy()
        await dataSource.query('UPDATE tasks SET source_uid = ? WHERE id = ?', ['tampered', task2.id])
        const mismatch = await runWithPaths(paths, ['--apply', '--prune', '--confirm-prune'], 'prune-mismatch.sqlite')
        expect(mismatch.code).toBe(1)
        expect(mismatch.errors.join('\n')).toContain('来源标识不一致')
        expect(existsSync(mismatch.backupPath)).toBe(false)
        expect((await dataSource.query('SELECT deleted_at AS deletedAt FROM tasks WHERE id = ?', [task2.id]) as Array<{ deletedAt: string | null }>)[0]?.deletedAt).toBeNull()
        await dataSource.query('UPDATE tasks SET source_uid = ? WHERE id = ?', [originalSourceUid, task2.id])

        await dataSource.query('INSERT INTO "user" ("id", "email") VALUES (?, ?)', ['other-prune-owner', 'other-prune@example.com'])
        const otherListId = 'other-prune-list'
        await dataSource.query(
            `INSERT INTO lists (id, owner_id, name, sort_order, version, created_at, updated_at) VALUES (?, ?, ?, 0, 0, ?, ?)`,
            [otherListId, 'other-prune-owner', '他人清单', new Date().toISOString(), new Date().toISOString()],
        )
        await dataSource.query('UPDATE lists SET owner_id = ? WHERE id = ?', ['other-prune-owner', result.package.lists[0]!.id])
        const cross = await runWithPaths(paths, ['--apply', '--prune', '--confirm-prune'], 'prune-cross.sqlite')
        expect(cross.code).toBe(1)
        expect(cross.errors.join('\n')).toContain('不属于当前导入用户')
        expect(existsSync(cross.backupPath)).toBe(false)
    })

    it('全部实体写入后 prune 校验失败可整体回滚（包含任务 / 步骤 / 标签 / 提醒）', async () => {
        const result = convertedFixture()
        const parsed = parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: result.importMap,
            remindersValue: result.reminders,
            warningsValue: result.warnings,
            account: 'fixture',
        })
        await dataSource.query('INSERT INTO "user" ("id", "email") VALUES (?, ?)', ['other-exec-owner', 'other-exec@example.com'])
        const otherListId = 'other-exec-list'
        const otherTaskId = 'other-exec-task'
        const now = new Date().toISOString()
        await dataSource.query(
            `INSERT INTO lists (id, owner_id, name, sort_order, version, created_at, updated_at) VALUES (?, ?, ?, 0, 0, ?, ?)`,
            [otherListId, 'other-exec-owner', '他人清单', now, now],
        )
        await dataSource.query(
            `INSERT INTO tasks (id, list_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
            [otherTaskId, otherListId, '他人任务', now, now],
        )
        const importMap = {
            ...parsed.importMap,
            tasks: { ...parsed.importMap.tasks, 'extra-task': otherTaskId },
        }
        await expect(executeMicrosoftTodoApply(dataSource, {
            ownerId,
            packageValue: parsed.packageValue,
            importMap,
            reminders: parsed.reminders,
            warnings: parsed.warnings,
            prune: true,
            pruneConfirmed: true,
            now: new Date('2026-12-24T00:00:00.000Z'),
        })).rejects.toThrow(/不属于当前导入用户/)
        const counts = await dataSource.query(
            `SELECT (SELECT COUNT(*) FROM lists WHERE owner_id = ?) AS lists,
                    (SELECT COUNT(*) FROM tasks WHERE list_id IN (SELECT id FROM lists WHERE owner_id = ?)) AS tasks,
                    (SELECT COUNT(*) FROM task_steps) AS steps,
                    (SELECT COUNT(*) FROM tags) AS tags,
                    (SELECT COUNT(*) FROM reminders) AS reminders`,
            [ownerId, ownerId],
        ) as Array<Record<string, number>>
        expect(counts[0]).toEqual({ lists: 0, tasks: 0, steps: 0, tags: 0, reminders: 0 })
        expect(await dataSource.query('SELECT id FROM tasks WHERE id = ?', [otherTaskId]) as Array<{ id: string }>).toHaveLength(1)
    })

})
