import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import { sweepOrphanBackgrounds, uploadListBackground } from '../../../server/services/list-backgrounds'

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
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['owner'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['other'])
    dir = await mkdtemp(join(tmpdir(), 'caomei-todo-bg-orphans-'))
})

afterEach(async () => {
    await dataSource.destroy()
    await rm(dir, { recursive: true, force: true })
})

describe('背景图孤儿对账', () => {
    it('删除没有列表引用且超过宽限期的文件', async () => {
        const list = await createList(dataSource, 'owner', { name: '有背景' })
        const key = await uploadListBackground(dataSource, 'owner', list.id, { buffer: PNG }, { dir })
        const keptName = key.replace('custom:', '')
        const orphanName = '0192f0c4-0000-7000-8000-000000000000.png'
        await writeFile(join(dir, orphanName), PNG)

        const result = await sweepOrphanBackgrounds(dataSource, { dir, now: new Date(Date.now() + 7_200_000) })
        expect(result.deleted).toBe(1)
        await expect(stat(join(dir, keptName))).resolves.toBeTruthy()
        await expect(stat(join(dir, orphanName))).rejects.toMatchObject({ code: 'ENOENT' })
    })

    it('宽限期内的新文件与非法文件名不动', async () => {
        const orphanName = '0192f0c4-0000-7000-8000-000000000001.png'
        await writeFile(join(dir, orphanName), PNG)
        await writeFile(join(dir, 'notes.txt'), 'keep')
        const result = await sweepOrphanBackgrounds(dataSource, { dir, now: new Date() })
        expect(result.deleted).toBe(0)
        expect(result.skipped).toBeGreaterThanOrEqual(1)
        await expect(stat(join(dir, orphanName))).resolves.toBeTruthy()
        await expect(stat(join(dir, 'notes.txt'))).resolves.toBeTruthy()
    })

    it('软删除列表仍保留背景文件', async () => {
        const list = await createList(dataSource, 'owner', { name: '待删列表' })
        const key = await uploadListBackground(dataSource, 'owner', list.id, { buffer: PNG }, { dir })
        await dataSource.query('UPDATE lists SET deleted_at = ? WHERE id = ?', [new Date().toISOString(), list.id])
        const result = await sweepOrphanBackgrounds(dataSource, { dir, now: new Date(Date.now() + 7_200_000) })
        expect(result.deleted).toBe(0)
        await expect(stat(join(dir, key.replace('custom:', '')))).resolves.toBeTruthy()
    })

    it('目录不存在时返回零且不抛错', async () => {
        const missing = join(dir, 'nope')
        await expect(sweepOrphanBackgrounds(dataSource, { dir: missing })).resolves.toEqual({ deleted: 0, skipped: 0 })
        await mkdir(missing, { recursive: true })
    })
})
