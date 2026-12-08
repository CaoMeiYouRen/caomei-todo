import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve, sep } from 'node:path'
import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { AttachmentDto } from '../../../shared/types/attachments'
import { uuidv7 } from '../../utils/id'
import { getTaskAccess } from '../lists/access'
import { logChange } from '../sync/change-log'

const MAX_SIZE = 20 * 1024 * 1024
const ALLOWED_MIME = new Set([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
    'text/markdown',
    'application/zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
])

interface AttachmentRow {
    id: string
    task_id: string
    filename: string
    mime: string
    size: number
    storage_key: string
    created_at: string
    deleted_at: string | null
}

export interface AttachmentFile {
    row: AttachmentDto
    path: string
    mime: string
    filename: string
    buffer: Buffer
}

export function attachmentDir(custom?: string): string {
    return resolve(custom ?? ((process.env.ATTACHMENTS_DIR ?? '').trim() || './data/attachments'))
}

/**
 * 附件 storage_key 只能解析到附件目录内；越界返回 null。
 */
export function resolveAttachmentPath(directory: string, storageKey: string): string | null {
    const path = resolve(directory, storageKey)
    return path.startsWith(`${directory}${sep}`) ? path : null
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

/**
 * 文件名净化：去目录、控制字符与路径分隔符，限制长度。
 */
export function sanitizeFilename(input: string): string {
    const base = basename(input.replace(/\\/g, '/'))
        .replace(/^\.+$/, 'file')
        .split('')
        .filter((char) => {
            const code = char.charCodeAt(0)
            return code >= 32 && code !== 127 && char !== '\\' && char !== '/'
        })
        .join('')
        .trim()
    const safe = base.slice(0, 200)
    return safe || 'file'
}

export function validateAttachment(input: { size: number, mime: string }): void {
    if (input.size <= 0) {
        badRequest('文件不能为空')
    }
    if (input.size > MAX_SIZE) {
        badRequest('单个附件不能超过 20MB')
    }
    if (!ALLOWED_MIME.has(input.mime)) {
        badRequest('不支持的文件类型')
    }
}

function mapAttachment(row: AttachmentRow): AttachmentDto {
    return {
        id: row.id,
        taskId: row.task_id,
        filename: row.filename,
        mime: row.mime,
        size: Number(row.size),
        createdAt: row.created_at,
    }
}

export async function listAttachments(
    dataSource: DataSource,
    userId: string,
    taskId: string,
): Promise<AttachmentDto[]> {
    await getTaskAccess(dataSource, userId, taskId, 'viewer')
    const rows: AttachmentRow[] = await dataSource.query(
        `SELECT id, task_id, filename, mime, size, storage_key, created_at, deleted_at
         FROM attachments WHERE task_id = ? AND deleted_at IS NULL
         ORDER BY created_at ASC, id ASC`,
        [taskId],
    )
    return rows.map(mapAttachment)
}

export async function createAttachment(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    input: { buffer: Buffer, filename: string, mime: string },
    options: { storageDir?: string } = {},
): Promise<AttachmentDto> {
    await getTaskAccess(dataSource, userId, taskId, 'editor')
    validateAttachment({ size: input.buffer.length, mime: input.mime })
    const filename = sanitizeFilename(input.filename)
    const extensionSource = extname(filename).slice(1).toLowerCase().replace(/[^a-z0-9]/g, '')
    const extension = extensionSource ? `.${extensionSource.slice(0, 10)}` : '.bin'
    const id = uuidv7()
    const storageKey = `${id}${extension}`
    const directory = attachmentDir(options.storageDir)
    await mkdir(directory, { recursive: true })
    const path = join(directory, storageKey)
    await writeFile(path, input.buffer, { flag: 'wx', mode: 0o600 })
    const now = nowIso()
    try {
        await dataSource.query(
            `INSERT INTO attachments (id, task_id, filename, mime, size, storage_key, created_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
            [id, taskId, filename, input.mime, input.buffer.length, storageKey, now],
        )
    } catch (error) {
        await unlink(path).catch(() => undefined)
        throw error
    }
    try {
        await logChange(dataSource, { entity: 'task', entityId: taskId, op: 'update', actorId: userId })
    } catch (error) {
        console.warn('[attachments] 变更日志写入失败', error instanceof Error ? error.message : error)
    }
    return {
        id,
        taskId,
        filename,
        mime: input.mime,
        size: input.buffer.length,
        createdAt: now,
    }
}

/**
 * 下载校验：任务级访问权限 + storage_key 只能指向附件目录内。
 */
export async function readAttachment(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    attachmentId: string,
    options: { storageDir?: string } = {},
): Promise<AttachmentFile> {
    await getTaskAccess(dataSource, userId, taskId, 'viewer')
    const rows: AttachmentRow[] = await dataSource.query(
        `SELECT id, task_id, filename, mime, size, storage_key, created_at, deleted_at
         FROM attachments WHERE id = ? AND task_id = ? AND deleted_at IS NULL`,
        [attachmentId, taskId],
    )
    const row = rows[0]
    if (!row) {
        notFound('附件不存在')
    }
    const directory = attachmentDir(options.storageDir)
    const path = resolveAttachmentPath(directory, row.storage_key)
    if (!path) {
        notFound('附件不存在')
    }
    try {
        const buffer = await readFile(path)
        return { row: mapAttachment(row), path, mime: row.mime, filename: row.filename, buffer }
    } catch {
        notFound('附件文件不存在')
    }
}

export async function deleteAttachment(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    attachmentId: string,
): Promise<void> {
    await getTaskAccess(dataSource, userId, taskId, 'editor')
    const updated: Array<{ id: string }> = await dataSource.query(
        `UPDATE attachments SET deleted_at = ?
         WHERE id = ? AND task_id = ? AND deleted_at IS NULL
         RETURNING id`,
        [nowIso(), attachmentId, taskId],
    )
    if (!updated[0]) {
        notFound('附件不存在')
    }
    await logChange(dataSource, { entity: 'task', entityId: taskId, op: 'update', actorId: userId })
}
