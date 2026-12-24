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
import { runApplyMstodoCli, validateBackupTarget } from '../../../scripts/apply-mstodo-import'
import { convertMicrosoftTodo, type MicrosoftTodoRawBundle } from '../../../shared/migration/microsoft-todo'

let root: string
let databasePath: string
let dataSource: DataSource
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
) {
    const capture = captureIo()
    const backupPath = join(root, 'backup.sqlite')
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
    root = await mkdtemp(join(tmpdir(), 'caomei-mstodo-apply-cli-'))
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
    await rm(root, { recursive: true, force: true })
})

function fileFingerprint(path: string): string {
    return existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : 'missing'
}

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
        expect(run.logs.join('\n')).toContain('跳过：提醒 1 / 附件引用 1')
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

    it('缺少数据库 / 不支持的 --apply / 缺失用户均明确失败', async () => {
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

        const apply = await runWithPaths(paths, ['--apply'])
        expect(apply.code).toBe(1)
        expect(apply.errors.join('\n')).toContain('--apply 尚未接入')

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
        expect(defaultsCapture.logs.join('\n')).toContain('跳过：提醒 0 / 附件引用 0')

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
        expect(help.logs.join('\n')).toContain('Microsoft To Do 本地导入预检 CLI')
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
        expect(defaults.logs.join('\n')).toContain('跳过：提醒 1 / 附件引用 1')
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
        for (const suffix of ['.manifest.json', '.attachments', '.backgrounds']) {
            const target = base
            const sidecar = `${target}${suffix}`
            await writeFile(sidecar, 'x')
            expect(() => validateBackupTarget(backupSource, target), suffix).toThrow(/已存在/)
            await rm(sidecar)
        }
        const unwritableChecked = validateBackupTarget(backupSource, join(root, 'final-backup.sqlite'))
        expect(unwritableChecked).toBe(join(root, 'final-backup.sqlite'))
    })

})
