import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import { createStep, createTask } from '../../../server/services/tasks'
import { backupDatabase } from '../../../scripts/backup-database.mjs'
import { resolveInside, restoreDatabase } from '../../../scripts/restore-database.mjs'

let root: string
let dataSource: DataSource

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'caomei-restore-'))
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

async function seedAndBackup(): Promise<{ backup: string, attachments: string, backgrounds: string }> {
    const attachments = join(root, 'attachments')
    const backgrounds = join(root, 'list-backgrounds')
    await mkdir(join(attachments, 'nested'), { recursive: true })
    await mkdir(backgrounds, { recursive: true })
    await writeFile(join(attachments, 'nested', 'a.bin'), 'attachment')
    await writeFile(join(backgrounds, '00000000-0000-0000-0000-000000000000.png'), 'background')

    const list = await createList(dataSource, 'owner', { name: '恢复' })
    const task = await createTask(dataSource, 'owner', list.id, { title: '恢复任务' })
    await createStep(dataSource, 'owner', task.id, { title: '恢复步骤' })
    await dataSource.query(
        `INSERT INTO attachments (id, task_id, filename, mime, size, storage_key, created_at, deleted_at)
         VALUES ('a1', ?, 'a.bin', 'text/plain', 10, 'nested/a.bin', ?, NULL)`,
        [task.id, new Date().toISOString()],
    )
    await dataSource.query('UPDATE lists SET background_key = ? WHERE id = ?', ['custom:00000000-0000-0000-0000-000000000000.png', list.id])

    const backup = join(root, 'backup.sqlite')
    backupDatabase({ root, source: join(root, 'app.sqlite'), target: backup, attachmentsDir: attachments, backgroundsDir: backgrounds })
    return { backup, attachments, backgrounds }
}

describe('本机恢复 CLI', () => {
    it('恢复到新目录后计数与文件一致，记录能解析到文件', async () => {
        const { backup } = await seedAndBackup()
        const to = join(root, 'restored')
        const result = restoreDatabase({ backup, to })
        expect(result.counts).toEqual({ lists: 1, tasks: 1, steps: 1, attachments: 1 })
        expect((await readdir(join(to, 'attachments'), { recursive: true })).length).toBeGreaterThanOrEqual(2)
        expect(await readFile(join(to, 'attachments', 'nested', 'a.bin'), 'utf8')).toBe('attachment')
        expect(await readFile(join(to, 'list-backgrounds', '00000000-0000-0000-0000-000000000000.png'), 'utf8')).toBe('background')
        expect(existsSync(join(to, 'restore.manifest.json'))).toBe(true)

        const db = new Database(result.database, { readonly: true })
        try {
            expect(db.pragma('integrity_check', { simple: true })).toBe('ok')
            const row = db.prepare('SELECT COUNT(*) AS count FROM tasks').get() as { count: number }
            expect(Number(row.count)).toBe(1)
        } finally {
            db.close()
        }
    })

    it('目标已存在时默认拒绝且字节不变', async () => {
        const { backup } = await seedAndBackup()
        const to = join(root, 'occupied')
        await mkdir(to, { recursive: true })
        const existing = join(to, 'caomei-todo.sqlite')
        writeFileSync(existing, 'keep-me')
        expect(() => restoreDatabase({ backup, to })).toThrow(/目标已存在/)
        expect(readFileSync(existing, 'utf8')).toBe('keep-me')
    })

    it('--force 覆盖前保留旧目标', async () => {
        const { backup } = await seedAndBackup()
        const to = join(root, 'overwrite')
        await mkdir(to, { recursive: true })
        writeFileSync(join(to, 'caomei-todo.sqlite'), 'old')
        const result = restoreDatabase({ backup, to, force: true })
        expect(existsSync(result.database)).toBe(true)
        const backups = (await readdir(to)).filter((name) => name.includes('caomei-todo.sqlite.bak-'))
        expect(backups.length).toBe(1)
    })

    it('manifest steps 计数不一致时拒绝且不创建目标', async () => {
        const { backup } = await seedAndBackup()
        const manifest = JSON.parse(readFileSync(`${backup}.manifest.json`, 'utf8'))
        manifest.dbRows.steps = 999
        writeFileSync(`${backup}.manifest.json`, JSON.stringify(manifest))
        const to = join(root, 'steps-mismatch')
        expect(() => restoreDatabase({ backup, to })).toThrow(/计数不一致/)
        expect(existsSync(to)).toBe(false)
    })

    it('损坏的备份被拒绝且已存在的目标字节不变', async () => {
        await seedAndBackup()
        const corrupt = join(root, 'corrupt.sqlite')
        writeFileSync(corrupt, 'not-a-database')
        writeFileSync(`${corrupt}.manifest.json`, JSON.stringify({ dbRows: {} }))
        const to = join(root, 'corrupt-target')
        await mkdir(to, { recursive: true })
        const target = join(to, 'caomei-todo.sqlite')
        writeFileSync(target, 'keep-me')
        expect(() => restoreDatabase({ backup: corrupt, to })).toThrow()
        expect(readFileSync(target, 'utf8')).toBe('keep-me')
    })

    it('目标残留 WAL 时拒绝；--force 会一并移走', async () => {
        const { backup } = await seedAndBackup()
        const to = join(root, 'stale-wal')
        await mkdir(to, { recursive: true })
        writeFileSync(join(to, 'caomei-todo.sqlite-wal'), 'stale')
        expect(() => restoreDatabase({ backup, to })).toThrow(/目标已存在/)
        const result = restoreDatabase({ backup, to, force: true })
        expect(existsSync(`${result.database}-wal`)).toBe(false)
        expect((await readdir(to)).some((name) => name.includes('caomei-todo.sqlite-wal.bak-'))).toBe(true)

        const manifest = JSON.parse(await readFile(join(to, 'restore.manifest.json'), 'utf8'))
        expect(manifest.database).toBe(result.database)
        expect(manifest.source).toBe(backup)
    })

    it('缺表的备份被拒绝', async () => {
        const broken = join(root, 'missing-tables.sqlite')
        const db = new Database(broken)
        db.exec('CREATE TABLE "user" (id text primary key)')
        db.close()
        writeFileSync(`${broken}.manifest.json`, JSON.stringify({ dbRows: { lists: 0, tasks: 0, steps: 0, attachments: 0 } }))
        expect(() => restoreDatabase({ backup: broken, to: join(root, 'missing-target') })).toThrow(/缺少表/)
    })
})

describe('恢复换入失败回滚', () => {
    it('换入中途失败时把旧目标移回原位', async () => {
        const { backup } = await seedAndBackup()
        const to = join(root, 'rollback')
        await mkdir(to, { recursive: true })
        writeFileSync(join(to, 'caomei-todo.sqlite'), 'old-database')
        await mkdir(join(to, 'attachments'), { recursive: true })
        writeFileSync(join(to, 'attachments', 'old.bin'), 'old-attachment')

        const error = (): never => {
            throw new Error('injected swap failure')
        }
        expect(() => restoreDatabase({ backup, to, force: true, onBeforeSwap: error })).toThrow(/injected/)
        // 旧库与旧附件都回到原位，新库没有被换入。
        expect(readFileSync(join(to, 'caomei-todo.sqlite'), 'utf8')).toBe('old-database')
        expect(readFileSync(join(to, 'attachments', 'old.bin'), 'utf8')).toBe('old-attachment')
        expect(existsSync(join(to, 'caomei-todo.sqlite.bak-'))).toBe(false)
        const leftovers = (await readdir(to)).filter((name) => name.includes('.bak-'))
        expect(leftovers).toEqual([])
    })

    it('附件记录指向目录外时拒绝且不动目标', async () => {
        const { backup } = await seedAndBackup()
        const database = new Database(backup)
        database.prepare('UPDATE attachments SET storage_key = ? WHERE id = ?').run('../../escape.bin', 'a1')
        database.close()
        const manifest = JSON.parse(readFileSync(`${backup}.manifest.json`, 'utf8'))
        // 计数不变，仍然通过 manifest 校验，进入文件边界校验阶段。
        writeFileSync(`${backup}.manifest.json`, JSON.stringify(manifest))
        const to = join(root, 'traversal')
        expect(() => restoreDatabase({ backup, to })).toThrow(/路径非法/)
        expect(existsSync(join(to, 'caomei-todo.sqlite'))).toBe(false)
    })

    it('路径解析拒绝目录外与非法键', () => {
        expect(resolveInside('/data/attachments', 'nested/a.bin')).toBe('/data/attachments/nested/a.bin')
        expect(resolveInside('/data/attachments', '../escape.bin')).toBeNull()
        expect(resolveInside('/data/attachments', '')).toBeNull()
        expect(resolveInside('/data/attachments', 'nested/../../escape.bin')).toBeNull()
    })
})
