import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import { createListInvite, redeemListInvite } from '../../../server/services/lists/invites'
import {
    backgroundDir,
    getBackgroundKey,
    readListBackground,
    resolveBackgroundPath,
    setListBackground,
    sniffBackgroundImage,
    validateDeclaredLength,
    uploadListBackground,
    validateBackgroundUpload,
} from '../../../server/services/list-backgrounds'
import { purgeExpiredTrash } from '../../../server/services/trash/cleanup'
import { LIST_BACKGROUND_PRESETS } from '../../../shared/utils/list-background'

const PNG = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
])
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x1a, 0, 0, 0]), Buffer.from('WEBPVP8 ')])

let dataSource: DataSource
let dir: string
let listId: string

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    for (const id of ['owner', 'editor', 'viewer', 'stranger']) {
        await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
    }
    listId = (await createList(dataSource, 'owner', { name: '背景' })).id
    dir = await mkdtemp(join(tmpdir(), 'caomei-bg-'))
})

afterEach(async () => {
    await dataSource.destroy()
    await rm(dir, { recursive: true, force: true })
})

async function share(role: 'editor' | 'viewer', userId: string): Promise<void> {
    const { code } = await createListInvite(dataSource, 'owner', listId, { role })
    await redeemListInvite(dataSource, userId, code)
}

describe('列表背景图', () => {
    it('缺少或超限的 Content-Length 被拒绝', () => {
        expect(() => validateDeclaredLength(undefined)).toThrow()
        expect(() => validateDeclaredLength('0')).toThrow()
        expect(() => validateDeclaredLength(String(7 * 1024 * 1024))).toThrow(/5MB/)
        expect(validateDeclaredLength('1024')).toBe(1024)

        try {
            validateDeclaredLength(null)
            expect.unreachable('缺少 Content-Length 应抛错')
        } catch (error) {
            expect((error as { statusCode?: number }).statusCode).toBe(411)
        }
        try {
            validateDeclaredLength(String(7 * 1024 * 1024))
            expect.unreachable('超限 Content-Length 应抛错')
        } catch (error) {
            expect((error as { statusCode?: number }).statusCode).toBe(400)
        }
    })

    it('按文件头识别 JPEG / PNG / WebP，拒绝其它类型', () => {
        expect(sniffBackgroundImage(JPEG)).toEqual({ ext: 'jpg', mime: 'image/jpeg' })
        expect(sniffBackgroundImage(PNG)).toEqual({ ext: 'png', mime: 'image/png' })
        expect(sniffBackgroundImage(WEBP)).toEqual({ ext: 'webp', mime: 'image/webp' })
        expect(sniffBackgroundImage(Buffer.from('GIF89a'))).toBeNull()
        expect(() => validateBackgroundUpload(Buffer.from('not-an-image'))).toThrow()
    })

    it('超过 5MB 直接拒绝且不落盘', async () => {
        const oversized = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)])
        expect(() => validateBackgroundUpload(oversized)).toThrow(/5MB/)
        await expect(uploadListBackground(dataSource, 'owner', listId, { buffer: oversized }, { dir })).rejects.toThrow(/5MB/)
        expect(await readdir(dir)).toEqual([])
        expect(await getBackgroundKey(dataSource, listId)).toBeNull()
    })

    it('设置预设背景并可清空', async () => {
        const key = LIST_BACKGROUND_PRESETS[0]!.key
        expect(await setListBackground(dataSource, 'owner', listId, key)).toBe(key)
        expect(await getBackgroundKey(dataSource, listId)).toBe(key)
        expect(await setListBackground(dataSource, 'owner', listId, null)).toBeNull()
        expect(await getBackgroundKey(dataSource, listId)).toBeNull()
        await expect(setListBackground(dataSource, 'owner', listId, 'preset:unknown')).rejects.toThrow()
    })

    it('上传自定义背景写入目录，替换与清空删除旧文件', async () => {
        const first = await uploadListBackground(dataSource, 'owner', listId, { buffer: PNG }, { dir })
        const firstStorage = first.replace('custom:', '')
        expect((await stat(join(dir, firstStorage))).isFile()).toBe(true)

        const second = await uploadListBackground(dataSource, 'owner', listId, { buffer: JPEG }, { dir })
        const secondStorage = second.replace('custom:', '')
        await expect(stat(join(dir, firstStorage))).rejects.toThrow()
        expect((await stat(join(dir, secondStorage))).isFile()).toBe(true)

        const loaded = await readListBackground(dataSource, 'owner', listId, { dir })
        expect(loaded?.mime).toBe('image/jpeg')
        expect(loaded?.buffer.equals(JPEG)).toBe(true)

        await setListBackground(dataSource, 'owner', listId, null, { dir })
        await expect(stat(join(dir, secondStorage))).rejects.toThrow()
        expect(await readListBackground(dataSource, 'owner', listId, { dir })).toBeNull()
    })

    it('预设背景不产生文件，清除预设不报错', async () => {
        const key = LIST_BACKGROUND_PRESETS[1]!.key
        await setListBackground(dataSource, 'owner', listId, key, { dir })
        expect(await readListBackground(dataSource, 'owner', listId, { dir })).toBeNull()
        await setListBackground(dataSource, 'owner', listId, null, { dir })
        expect(await readListBackground(dataSource, 'owner', listId, { dir })).toBeNull()
    })

    it('文件缺失时回退为无背景', async () => {
        const key = await uploadListBackground(dataSource, 'owner', listId, { buffer: WEBP }, { dir })
        await rm(join(dir, key.replace('custom:', '')))
        expect(await readListBackground(dataSource, 'owner', listId, { dir })).toBeNull()
    })

    it('viewer 403、非成员 404，editor 可改', async () => {
        await share('viewer', 'viewer')
        await share('editor', 'editor')
        await expect(setListBackground(dataSource, 'viewer', listId, null)).rejects.toMatchObject({ statusCode: 403 })
        await expect(setListBackground(dataSource, 'stranger', listId, null)).rejects.toMatchObject({ statusCode: 404 })
        await expect(uploadListBackground(dataSource, 'editor', listId, { buffer: PNG }, { dir })).resolves.toContain('custom:')
        // viewer 可以查看背景，但不能写入。
        expect((await readListBackground(dataSource, 'viewer', listId, { dir }))?.key).toContain('custom:')
    })

    it('路径穿越被拒绝', () => {
        expect(resolveBackgroundPath(dir, '../escape.png')).toBeNull()
        expect(resolveBackgroundPath(dir, 'not-a-uuid.png')).toBeNull()
        expect(resolveBackgroundPath(dir, '01234567-89ab-cdef-0123-456789abcdef.png')).not.toBeNull()
    })

    it('物理清理已删除列表时删除自定义背景', async () => {
        const key = await uploadListBackground(dataSource, 'owner', listId, { buffer: PNG }, { dir })
        const storageKey = key.replace('custom:', '')
        const file = join(dir, storageKey)
        expect((await stat(file)).isFile()).toBe(true)
        const old = new Date(Date.now() - 40 * 24 * 3600_000).toISOString()
        await dataSource.query('UPDATE lists SET deleted_at = ? WHERE id = ?', [old, listId])
        await purgeExpiredTrash(dataSource, new Date(), 30, { backgroundDir: dir })
        await expect(stat(file)).rejects.toThrow()
        expect(backgroundDir(dir)).toBe(dir)
    })
})
