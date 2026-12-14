import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { createError } from 'h3'
import { sniffBackgroundImage, type BackgroundImage } from '../list-backgrounds'
import { stripImageMetadata } from '../list-backgrounds/sanitize'
import { attachmentDir } from '../attachments'

export const MAX_AVATAR_SIZE = 2 * 1024 * 1024

const AVATAR_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface AvatarFile {
    buffer: Buffer
    mime: string
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

/**
 * 头像默认落在附件目录下的 avatars，随附件一起进入备份与恢复。
 */
export function avatarDir(custom?: string): string {
    if (custom) {
        return resolve(custom)
    }
    const configured = (process.env.AVATARS_DIR ?? '').trim()
    if (configured) {
        return resolve(configured)
    }
    return resolve(attachmentDir(), 'avatars')
}

export function resolveAvatarPath(directory: string, userId: string): string | null {
    if (!AVATAR_ID_PATTERN.test(userId)) {
        return null
    }
    const path = resolve(directory, userId)
    return path.startsWith(`${directory}${sep}`) ? path : null
}

export function validateAvatarUpload(buffer: Buffer): BackgroundImage {
    if (buffer.length === 0) {
        badRequest('头像不能为空')
    }
    if (buffer.length > MAX_AVATAR_SIZE) {
        badRequest('头像不能超过 2MB')
    }
    const image = sniffBackgroundImage(buffer)
    if (!image) {
        badRequest('仅支持 JPEG / PNG / WebP 头像')
    }
    return image
}

export async function saveAvatar(
    userId: string,
    buffer: Buffer,
    options: { dir?: string } = {},
): Promise<{ updatedAt: string }> {
    const image = validateAvatarUpload(buffer)
    const directory = avatarDir(options.dir)
    const path = resolveAvatarPath(directory, userId)
    if (!path) {
        badRequest('用户 ID 无效')
    }
    await mkdir(directory, { recursive: true, mode: 0o700 })
    await writeFile(path, stripImageMetadata(buffer, image), { mode: 0o600 })
    return { updatedAt: new Date().toISOString() }
}

export async function readAvatar(
    userId: string,
    options: { dir?: string } = {},
): Promise<AvatarFile | null> {
    const path = resolveAvatarPath(avatarDir(options.dir), userId)
    if (!path) {
        return null
    }
    try {
        const buffer = await readFile(path)
        const image = sniffBackgroundImage(buffer)
        if (!image) {
            return null
        }
        return { buffer, mime: image.mime }
    } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') {
            return null
        }
        throw error
    }
}

export async function deleteAvatar(
    userId: string,
    options: { dir?: string } = {},
): Promise<void> {
    const path = resolveAvatarPath(avatarDir(options.dir), userId)
    if (!path) {
        return
    }
    try {
        await unlink(path)
    } catch (error) {
        if ((error as { code?: string }).code !== 'ENOENT') {
            throw error
        }
    }
}
