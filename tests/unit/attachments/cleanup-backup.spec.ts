import { statSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import { createTask } from '../../../server/services/tasks'
import { cleanupExpiredAttachments } from '../../../server/services/attachments/cleanup'
import { backupDatabase } from '../../../scripts/backup-database.mjs'

let root: string
let dataSource: DataSource

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'caomei-backup-'))
    dataSource = createDataSource(`sqlite://${join(root, 'app.sqlite')}`)
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['owner'])
})

afterEach(async () => {
    await dataSource.destroy()
    await rm(root, { recursive: true, force: true })
})

describe('附件清理与备份', () => {
    it('只清理超过保留期的软删除附件与文件', async () => {
        const storageDir = join(root, 'attachments')
        await writeFile(join(root, 'placeholder'), '')
        await mkdir(storageDir, { recursive: true })
        const list = await createList(dataSource, 'owner', { name: '附件清理' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '任务' })
        for (const [id, key, deletedAt] of [
            ['old', 'old.bin', '2000-01-01T00:00:00.000Z'],
            ['recent', 'recent.bin', new Date().toISOString()],
        ] as const) {
            await dataSource.query(
                `INSERT INTO attachments (id, task_id, filename, mime, size, storage_key, created_at, deleted_at)
                 VALUES (?, ?, ?, 'text/plain', 1, ?, ?, ?)`,
                [id, task.id, key, key, new Date().toISOString(), deletedAt],
            )
            await writeFile(join(storageDir, key), 'x')
        }

        const result = await cleanupExpiredAttachments(dataSource, new Date(), { storageDir })
        expect(result.deleted).toBe(1)
        expect(result.failed).toBe(0)
        const rows: Array<{ id: string }> = await dataSource.query('SELECT id FROM attachments')
        expect(rows.map((row) => row.id)).toEqual(['recent'])
        expect(await readdir(storageDir)).toEqual(['recent.bin'])
    })

    it('非 ENOENT 删除失败时保留索引；孤儿文件超过保留期才清理', async () => {
        const storageDir = join(root, 'attachments-orphan')
        await mkdir(storageDir, { recursive: true })
        const list = await createList(dataSource, 'owner', { name: '失败分支' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '任务' })
        // 目录占用同名路径，unlink 返回 EISDIR/EPERM，不应删索引。
        await mkdir(join(storageDir, 'busy.bin'))
        await dataSource.query(
            `INSERT INTO attachments (id, task_id, filename, mime, size, storage_key, created_at, deleted_at)
             VALUES ('busy', ?, 'busy.bin', 'text/plain', 1, 'busy.bin', ?, '2000-01-01T00:00:00.000Z')`,
            [task.id, '2000-01-01T00:00:00.000Z'],
        )
        // 孤儿文件：命名符合 storage_key 且 mtime 超过保留期。
        const orphan = '00000000-0000-0000-0000-000000000000.bin'
        await writeFile(join(storageDir, orphan), 'orphan')
        await utimes(join(storageDir, orphan), new Date('2000-01-01'), new Date('2000-01-01'))

        const result = await cleanupExpiredAttachments(dataSource, new Date(), { storageDir, orphanScan: true })
        expect(result.failed).toBe(1)
        expect(result.orphans).toBe(1)
        const rows: Array<{ id: string }> = await dataSource.query('SELECT id FROM attachments')
        expect(rows.map((row) => row.id)).toEqual(['busy'])
        expect(await readdir(storageDir)).toEqual(['busy.bin'])
    })

    it('备份包含数据库、附件文件与清单，重复目标与源相同被拒绝，恢复计数一致', async () => {
        const storageDir = join(root, 'attachments')
        await mkdir(storageDir, { recursive: true })
        await writeFile(join(storageDir, 'a.bin'), 'a')
        await writeFile(join(storageDir, 'b.bin'), 'b')
        const list = await createList(dataSource, 'owner', { name: '备份' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '任务' })
        await dataSource.query(
            `INSERT INTO attachments (id, task_id, filename, mime, size, storage_key, created_at, deleted_at)
             VALUES ('a1', ?, 'a.bin', 'text/plain', 1, 'a.bin', ?, NULL)`,
            [task.id, new Date().toISOString()],
        )

        const target = join(root, 'backup.sqlite')
        const result = backupDatabase({ root, source: join(root, 'app.sqlite'), target, attachmentsDir: storageDir })
        expect(result.attachments).toBe(2)
        expect(result.dbRows.attachments).toBe(1)
        expect(result.dbRows.lists).toBe(1)
        expect(result.dbRows.tasks).toBe(1)
        const manifest = JSON.parse(await readFile(`${target}.manifest.json`, 'utf8')) as {
            attachments: number
            dbRows: { lists: number, tasks: number, steps: number, attachments: number }
            integrity: string
            createdAt: string
        }
        expect(manifest.attachments).toBe(2)
        expect(manifest.dbRows.attachments).toBe(1)
        expect(manifest.dbRows.lists).toBe(1)
        expect(manifest.dbRows.tasks).toBe(1)
        expect(manifest.dbRows.steps).toBe(0)
        expect(manifest.integrity).toBe('ok')

        const db = new Database(target)
        try {
            const row = db.prepare('SELECT COUNT(*) AS count FROM attachments').get() as { count: number }
            expect(Number(row.count)).toBe(1)
        } finally {
            db.close()
        }
        expect(await readFile(join(result.attachmentsDir!, 'a.bin'), 'utf8')).toBe('a')

        // 恢复到全新目录后计数一致。
        const restoreDir = join(root, 'restore')
        await mkdir(restoreDir, { recursive: true })
        await cp(target, join(restoreDir, 'app.sqlite'))
        await cp(result.attachmentsDir!, join(restoreDir, 'attachments'), { recursive: true })
        const restored = new Database(join(restoreDir, 'app.sqlite'))
        try {
            const rows = restored.prepare('SELECT COUNT(*) AS count FROM attachments').get() as { count: number }
            expect(Number(rows.count)).toBe(manifest.dbRows.attachments)
        } finally {
            restored.close()
        }
        expect((await readdir(join(restoreDir, 'attachments'))).length).toBe(manifest.attachments)

        // 源与目标相同必须拒绝，且不破坏源库。
        expect(() => backupDatabase({ root, source: join(root, 'app.sqlite'), target: join(root, 'app.sqlite') }))
            .toThrow('备份目标不能等于源数据库')
        // 重复目标保留旧备份且 manifest 时间不变。
        expect(() => backupDatabase({ root, source: join(root, 'app.sqlite'), target, attachmentsDir: storageDir }))
            .toThrow('备份集已存在')
        const unchanged = JSON.parse(await readFile(`${target}.manifest.json`, 'utf8')) as { createdAt: string }
        expect(unchanged.createdAt).toBe(manifest.createdAt)

        // 失败注入：数据库已 rename 后附件 rename 失败，已提交产物必须回滚。
        const runFault = async (stage: 'attachments' | 'manifest'): Promise<void> => {
            const faultTarget = join(root, `fault-${stage}.sqlite`)
            expect(() => backupDatabase({
                root,
                source: join(root, 'app.sqlite'),
                target: faultTarget,
                attachmentsDir: storageDir,
                faults: { failRename: stage },
            })).toThrow('测试注入')
            expect(() => statSync(faultTarget)).toThrow()
            expect(() => statSync(`${faultTarget}.manifest.json`)).toThrow()
            expect(() => statSync(`${faultTarget}.attachments`)).toThrow()
            expect((await readdir(root)).some((name) => name.includes(`fault-${stage}.sqlite.tmp`))).toBe(false)
        }
        await runFault('attachments')
        await runFault('manifest')

        // WAL / SHM 目标拒绝
        expect(() => backupDatabase({ root, source: join(root, 'app.sqlite'), target: `${target}-wal` }))
            .toThrow('WAL / SHM')
        expect(() => backupDatabase({ root, source: join(root, 'app.sqlite'), target: `${target}-shm` }))
            .toThrow('WAL / SHM')
    })

    it('备份包含列表背景目录并在失败注入时回滚', async () => {
        const backgroundsDir = join(root, 'list-backgrounds')
        await mkdir(backgroundsDir, { recursive: true })
        await writeFile(join(backgroundsDir, 'b1.png'), 'one')
        await writeFile(join(backgroundsDir, 'b2.jpg'), 'two')

        const target = join(root, 'bg-backup.sqlite')
        const result = backupDatabase({
            root,
            source: join(root, 'app.sqlite'),
            target,
            backgroundsDir,
        })
        expect(result.backgrounds).toBe(2)
        expect(result.backgroundsDir).toBe(`${target}.backgrounds`)
        const manifest = JSON.parse(await readFile(`${target}.manifest.json`, 'utf8')) as {
            backgrounds: number
            backgroundsDir: string
            backgroundsDirExists: boolean
        }
        expect(manifest.backgrounds).toBe(2)
        expect(manifest.backgroundsDir).toBe(`${target}.backgrounds`)
        expect(manifest.backgroundsDirExists).toBe(true)
        expect(await readFile(join(result.backgroundsDir!, 'b1.png'), 'utf8')).toBe('one')

        // 失败注入：背景目录 rename 失败时，已提交的数据库与清单也要回滚。
        const faultTarget = join(root, 'bg-fault.sqlite')
        expect(() => backupDatabase({
            root,
            source: join(root, 'app.sqlite'),
            target: faultTarget,
            backgroundsDir,
            faults: { failRename: 'backgrounds' },
        })).toThrow('测试注入')
        expect(() => statSync(faultTarget)).toThrow()
        expect(() => statSync(`${faultTarget}.backgrounds`)).toThrow()
        expect(() => statSync(`${faultTarget}.manifest.json`)).toThrow()

        // 缺少背景目录时 manifest 记录为不存在，不阻塞备份。
        const emptyTarget = join(root, 'bg-empty.sqlite')
        const empty = backupDatabase({
            root,
            source: join(root, 'app.sqlite'),
            target: emptyTarget,
            backgroundsDir: join(root, 'missing-backgrounds'),
        })
        expect(empty.backgrounds).toBe(0)
        expect(empty.backgroundsDir).toBeNull()
    })

    it('独立头像 / 产出物目录备份失败注入回滚，chmod 失败 fail-closed', async () => {
        const avatarsDir = join(root, 'avatars')
        const artifactsDir = join(root, 'artifacts')
        await mkdir(avatarsDir, { recursive: true })
        await mkdir(artifactsDir, { recursive: true })
        await writeFile(join(avatarsDir, 'avatar-user'), 'avatar')
        await writeFile(join(artifactsDir, 'out.txt'), 'artifact')

        const assertFaultRollback = (stage: 'avatars' | 'artifacts'): void => {
            const target = join(root, `fault-${stage}.sqlite`)
            expect(() => backupDatabase({
                root,
                source: join(root, 'app.sqlite'),
                target,
                avatarsDir,
                artifactsDir,
                faults: { failRename: stage },
            })).toThrow('测试注入')
            expect(() => statSync(target)).toThrow()
            expect(() => statSync(`${target}.avatars`)).toThrow()
            expect(() => statSync(`${target}.artifacts`)).toThrow()
            expect(() => statSync(`${target}.manifest.json`)).toThrow()
        }
        assertFaultRollback('avatars')
        assertFaultRollback('artifacts')

        const chmodTarget = join(root, 'fault-chmod.sqlite')
        expect(() => backupDatabase({
            root,
            source: join(root, 'app.sqlite'),
            target: chmodTarget,
            avatarsDir,
            artifactsDir,
            faults: { failChmod: true },
        })).toThrow('测试注入：chmod 失败')
        expect(() => statSync(chmodTarget)).toThrow()
        expect(() => statSync(`${chmodTarget}.manifest.json`)).toThrow()
        expect((await readdir(root)).some((name) => name.includes('fault-chmod.sqlite.tmp'))).toBe(false)
    })
})
