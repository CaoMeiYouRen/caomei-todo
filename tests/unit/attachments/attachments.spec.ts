import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import {
    createAttachment,
    deleteAttachment,
    listAttachments,
    readAttachment,
    sanitizeFilename,
    validateAttachment,
} from '../../../server/services/attachments'
import { createList } from '../../../server/services/lists'
import { createListInvite, redeemListInvite } from '../../../server/services/lists/invites'
import { createTask } from '../../../server/services/tasks'

let dataSource: DataSource
let storageDir: string

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
}

async function share(listId: string, role: 'editor' | 'viewer', userId: string): Promise<void> {
    const { code } = await createListInvite(dataSource, 'owner', listId, { role })
    await redeemListInvite(dataSource, userId, code)
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seedUser('owner')
    await seedUser('editor')
    await seedUser('viewer')
    await seedUser('outsider')
    storageDir = await mkdtemp(join(tmpdir(), 'caomei-attachments-'))
})

afterEach(async () => {
    await dataSource.destroy()
    await rm(storageDir, { recursive: true, force: true })
})

describe('任务附件', () => {
    it('编辑器上传、成员下载，文件落在指定目录', async () => {
        const list = await createList(dataSource, 'owner', { name: '附件' })
        await share(list.id, 'editor', 'editor')
        await share(list.id, 'viewer', 'viewer')
        const task = await createTask(dataSource, 'owner', list.id, { title: '带附件' })

        const attachment = await createAttachment(dataSource, 'editor', task.id, {
            buffer: Buffer.from('hello'),
            filename: '../../报告.png',
            mime: 'image/png',
        }, { storageDir })
        expect(attachment.filename).toBe('报告.png')
        expect(attachment.size).toBe(5)

        const listResult = await listAttachments(dataSource, 'viewer', task.id)
        expect(listResult.map((item) => item.id)).toEqual([attachment.id])
        const file = await readAttachment(dataSource, 'viewer', task.id, attachment.id, { storageDir })
        expect(file.buffer.toString()).toBe('hello')
        expect(file.mime).toBe('image/png')

        const files = await readdir(storageDir)
        expect(files).toHaveLength(1)
    })

    it('大小与 MIME 白名单、viewer 上传与非成员访问', async () => {
        const list = await createList(dataSource, 'owner', { name: '限制' })
        await share(list.id, 'viewer', 'viewer')
        const task = await createTask(dataSource, 'owner', list.id, { title: '限制' })

        await expect(createAttachment(dataSource, 'owner', task.id, {
            buffer: Buffer.alloc(20 * 1024 * 1024 + 1),
            filename: 'big.bin',
            mime: 'image/png',
        }, { storageDir })).rejects.toMatchObject({ statusCode: 400 })
        await expect(createAttachment(dataSource, 'owner', task.id, {
            buffer: Buffer.from('<script>'),
            filename: 'x.html',
            mime: 'text/html',
        }, { storageDir })).rejects.toMatchObject({ statusCode: 400 })
        await expect(createAttachment(dataSource, 'viewer', task.id, {
            buffer: Buffer.from('x'),
            filename: 'x.png',
            mime: 'image/png',
        }, { storageDir })).rejects.toMatchObject({ statusCode: 403 })
        await expect(listAttachments(dataSource, 'outsider', task.id)).rejects.toMatchObject({ statusCode: 404 })

        expect(() => validateAttachment({ size: 0, mime: 'image/png' })).toThrow()
        expect(sanitizeFilename('a/b\\c.txt')).toBe('c.txt')
    })

    it('软删除后列表与下载不可见，storage_key 不能越过附件目录', async () => {
        const list = await createList(dataSource, 'owner', { name: '删除' })
        const task = await createTask(dataSource, 'owner', list.id, { title: '删除附件' })
        const attachment = await createAttachment(dataSource, 'owner', task.id, {
            buffer: Buffer.from('data'),
            filename: 'a.txt',
            mime: 'text/plain',
        }, { storageDir })

        await deleteAttachment(dataSource, 'owner', task.id, attachment.id)
        await expect(listAttachments(dataSource, 'owner', task.id)).resolves.toHaveLength(0)
        await expect(readAttachment(dataSource, 'owner', task.id, attachment.id, { storageDir }))
            .rejects.toMatchObject({ statusCode: 404 })

        const another = await createAttachment(dataSource, 'owner', task.id, {
            buffer: Buffer.from('data'),
            filename: 'b.txt',
            mime: 'text/plain',
        }, { storageDir })
        // 目录外放一个哨兵文件：若前缀校验被移除，readFile 会成功并泄露内容。
        await writeFile(join(storageDir, '..', `escape-${process.pid}.txt`), 'top-secret')
        await dataSource.query('UPDATE attachments SET storage_key = ? WHERE id = ?', [`../escape-${process.pid}.txt`, another.id])
        await expect(readAttachment(dataSource, 'owner', task.id, another.id, { storageDir }))
            .rejects.toMatchObject({ statusCode: 404 })
        await dataSource.query('UPDATE attachments SET storage_key = ? WHERE id = ?', ['/etc/passwd', another.id])
        await expect(readAttachment(dataSource, 'owner', task.id, another.id, { storageDir }))
            .rejects.toMatchObject({ statusCode: 404 })
    })
})
