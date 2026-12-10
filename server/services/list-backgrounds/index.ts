import { mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import { isPresetBackgroundKey } from '../../../shared/utils/list-background'
import { uuidv7 } from '../../utils/id'
import { assertListRole } from '../lists/permissions'
import { getList } from '../lists'
import { logChange } from '../sync/change-log'
import { stripImageMetadata } from './sanitize'

export const MAX_BACKGROUND_SIZE = 5 * 1024 * 1024

const CUSTOM_PREFIX = 'custom:'
const STORAGE_PATTERN = /^[0-9a-f-]{36}\.(jpg|png|webp)$/

export interface BackgroundImage {
    ext: 'jpg' | 'png' | 'webp'
    mime: string
}

export interface ListBackgroundFile {
    key: string
    buffer: Buffer
    mime: string
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

export function backgroundDir(custom?: string): string {
    return resolve(custom ?? ((process.env.LIST_BACKGROUNDS_DIR ?? '').trim() || './data/list-backgrounds'))
}

/**
 * 自定义背景文件路径只能落在背景目录内；越界返回 null。
 */
export function resolveBackgroundPath(directory: string, storageKey: string): string | null {
    if (!STORAGE_PATTERN.test(storageKey)) {
        return null
    }
    const path = resolve(directory, storageKey)
    return path.startsWith(`${directory}${sep}`) ? path : null
}

/**
 * 仅按文件头识别 JPEG / PNG / WebP，不信任客户端 MIME。
 */
/**
 * 上传前校验 Content-Length：缺失或非正数拒绝（防止 chunked 无上限缓冲），超过上限提前 400。
 */
export function validateDeclaredLength(raw: string | null | undefined): number {
    const length = Number(raw ?? 0)
    if (!Number.isFinite(length) || length <= 0) {
        throw createError({ statusCode: 411, statusMessage: '上传需要 Content-Length' })
    }
    if (length > MAX_BACKGROUND_SIZE + 1024 * 1024) {
        badRequest('背景图不能超过 5MB')
    }
    return length
}

export function sniffBackgroundImage(buffer: Buffer): BackgroundImage | null {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return { ext: 'jpg', mime: 'image/jpeg' }
    }
    if (buffer.length >= 8
        && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
        && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) {
        return { ext: 'png', mime: 'image/png' }
    }
    if (buffer.length >= 12
        && buffer.toString('ascii', 0, 4) === 'RIFF'
        && buffer.toString('ascii', 8, 12) === 'WEBP') {
        return { ext: 'webp', mime: 'image/webp' }
    }
    return null
}

export function validateBackgroundUpload(buffer: Buffer): BackgroundImage {
    if (buffer.length === 0) {
        badRequest('背景图不能为空')
    }
    if (buffer.length > MAX_BACKGROUND_SIZE) {
        badRequest('背景图不能超过 5MB')
    }
    const image = sniffBackgroundImage(buffer)
    if (!image) {
        badRequest('仅支持 JPEG / PNG / WebP 背景图')
    }
    return image
}

function isCustomKey(key: string | null): boolean {
    return typeof key === 'string' && key.startsWith(CUSTOM_PREFIX)
}

function storageKeyOf(key: string): string {
    return key.slice(CUSTOM_PREFIX.length)
}

async function removeCustomFile(storageKey: string, directory: string): Promise<void> {
    const path = resolveBackgroundPath(directory, storageKey)
    if (!path) {
        return
    }
    try {
        await unlink(path)
    } catch (error) {
        if ((error as { code?: string }).code !== 'ENOENT') {
            console.warn('[list-background] 删除旧文件失败', (error as { code?: string }).code ?? 'unknown')
        }
    }
}

export async function getBackgroundKey(dataSource: DataSource, listId: string): Promise<string | null> {
    const rows: Array<{ background_key: string | null }> = await dataSource.query(
        'SELECT background_key FROM lists WHERE id = ? AND deleted_at IS NULL',
        [listId],
    )
    return rows[0]?.background_key ?? null
}

async function persistBackgroundKey(
    dataSource: DataSource,
    userId: string,
    listId: string,
    key: string | null,
): Promise<void> {
    await dataSource.query(
        `UPDATE lists SET background_key = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND deleted_at IS NULL`,
        [key, new Date().toISOString(), listId],
    )
    // 同步日志是尽力而为：失败不能反过来删掉已经生效的文件。
    try {
        const updated = await getList(dataSource, userId, listId)
        await logChange(dataSource, {
            entity: 'list',
            entityId: listId,
            op: 'update',
            actorId: userId,
            payload: updated,
        })
    } catch (error) {
        console.warn('[list-background] 记录变更日志失败', error instanceof Error ? error.message : error)
    }
}

/**
 * 设置预设背景或清空；替换 / 清除自定义背景时删除旧文件。
 */
export async function setListBackground(
    dataSource: DataSource,
    userId: string,
    listId: string,
    key: string | null,
    options: { dir?: string } = {},
): Promise<string | null> {
    await assertListRole(dataSource, userId, listId, 'editor')
    if (key !== null && !isPresetBackgroundKey(key)) {
        badRequest('背景 key 无效')
    }
    const previous = await getBackgroundKey(dataSource, listId)
    if (previous === key) {
        return key
    }
    await persistBackgroundKey(dataSource, userId, listId, key)
    if (isCustomKey(previous) && previous) {
        await removeCustomFile(storageKeyOf(previous), backgroundDir(options.dir))
    }
    return key
}

/**
 * 上传自定义背景：校验文件头与大小，写入新文件并替换旧自定义背景。
 */
export async function uploadListBackground(
    dataSource: DataSource,
    userId: string,
    listId: string,
    input: { buffer: Buffer },
    options: { dir?: string } = {},
): Promise<string> {
    await assertListRole(dataSource, userId, listId, 'editor')
    const image = validateBackgroundUpload(input.buffer)
    const directory = backgroundDir(options.dir)
    const storageKey = `${uuidv7()}.${image.ext}`
    const path = resolveBackgroundPath(directory, storageKey)
    if (!path) {
        badRequest('背景路径无效')
    }
    const previous = await getBackgroundKey(dataSource, listId)
    await mkdir(dirname(path), { recursive: true })
    // 落盘前剥离 EXIF / XMP / IPTC 等元数据，避免定位与设备信息外泄。
    await writeFile(path, stripImageMetadata(input.buffer, image))
    try {
        await persistBackgroundKey(dataSource, userId, listId, `${CUSTOM_PREFIX}${storageKey}`)
    } catch (error) {
        await removeCustomFile(storageKey, directory)
        throw error
    }
    if (isCustomKey(previous) && previous) {
        await removeCustomFile(storageKeyOf(previous), directory)
    }
    return `${CUSTOM_PREFIX}${storageKey}`
}

/**
 * 读取自定义背景；预设由静态资源提供，这里返回 null。
 * 文件缺失时按“无背景”回退，不报错。
 */
export async function readListBackground(
    dataSource: DataSource,
    userId: string,
    listId: string,
    options: { dir?: string } = {},
): Promise<ListBackgroundFile | null> {
    await assertListRole(dataSource, userId, listId, 'viewer')
    const key = await getBackgroundKey(dataSource, listId)
    if (!isCustomKey(key) || !key) {
        return null
    }
    const storageKey = storageKeyOf(key)
    const path = resolveBackgroundPath(backgroundDir(options.dir), storageKey)
    if (!path) {
        return null
    }
    try {
        const buffer = await readFile(path)
        const image = sniffBackgroundImage(buffer)
        return { key, buffer, mime: image?.mime ?? 'application/octet-stream' }
    } catch {
        return null
    }
}

/**
 * 物理清理列表时删除自定义背景；预设无文件可删。
 */
export async function removeListBackgroundFile(key: string | null, options: { dir?: string } = {}): Promise<void> {
    if (!isCustomKey(key) || !key) {
        return
    }
    await removeCustomFile(storageKeyOf(key), backgroundDir(options.dir))
}

export interface BackgroundOrphanSweepResult {
    deleted: number
    skipped: number
}

/**
 * 对账背景目录与索引：删除没有任何列表引用的自定义背景文件。
 *
 * 只清理超过 `minAgeMs`（默认 1 小时）的文件，避免删掉正在上传、尚未落库的新文件；
 * 软删除的列表仍保留 `background_key`，因此不会被误删。
 */
export async function sweepOrphanBackgrounds(
    dataSource: DataSource,
    options: { dir?: string, now?: Date, minAgeMs?: number } = {},
): Promise<BackgroundOrphanSweepResult> {
    const directory = backgroundDir(options.dir)
    const now = options.now ?? new Date()
    const minAgeMs = options.minAgeMs ?? 3_600_000
    const cutoff = now.getTime() - minAgeMs
    const rows: Array<{ background_key: string | null }> = await dataSource.query(
        `SELECT background_key FROM lists WHERE background_key LIKE '${CUSTOM_PREFIX}%'`,
    )
    const known = new Set(rows
        .map((row) => row.background_key)
        .filter((key): key is string => isCustomKey(key))
        .map(storageKeyOf))
    let deleted = 0
    let skipped = 0
    let filenames: string[]
    try {
        filenames = await readdir(directory)
    } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') {
            return { deleted, skipped }
        }
        throw error
    }
    for (const filename of filenames) {
        if (known.has(filename) || !STORAGE_PATTERN.test(filename)) {
            continue
        }
        const path = resolveBackgroundPath(directory, filename)
        if (!path) {
            skipped += 1
            continue
        }
        try {
            const info = await stat(path)
            if (!info.isFile() || info.mtimeMs > cutoff) {
                skipped += 1
                continue
            }
            await unlink(path)
            deleted += 1
        } catch (error) {
            if ((error as { code?: string }).code === 'ENOENT') {
                continue
            }
            skipped += 1
            console.warn('[list-background] 孤儿清理失败', (error as { code?: string }).code ?? 'unknown')
        }
    }
    return { deleted, skipped }
}
