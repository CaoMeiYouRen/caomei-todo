import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    avatarDir,
    avatarMaxSizeBytes,
    avatarMaxSizeMb,
    deleteAvatar,
    readAvatar,
    resolveAvatarPath,
    saveAvatar,
    validateAvatarDeclaredLength,
    validateAvatarUpload,
} from '../../../server/services/avatars'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])
const PNG = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
])
const JPEG_WITH_EXIF = Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    Buffer.from([0xff, 0xe1]),
    Buffer.from([0x00, 0x13]),
    Buffer.from('Exif\0\0secret-meta', 'binary'),
    Buffer.from([0xff, 0xd9]),
])
const USER_ID = '01234567-89ab-cdef-0123-456789abcdef'

let dir: string

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'caomei-avatar-'))
})

afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
})

describe('用户头像', () => {
    it('按文件头识别 JPEG / PNG，拒绝空文件、超大文件与其它格式', () => {
        expect(validateAvatarUpload(JPEG)).toEqual({ ext: 'jpg', mime: 'image/jpeg' })
        expect(validateAvatarUpload(PNG)).toEqual({ ext: 'png', mime: 'image/png' })
        expect(() => validateAvatarUpload(Buffer.alloc(0))).toThrow('头像不能为空')
        expect(() => validateAvatarUpload(Buffer.concat([PNG, Buffer.alloc(avatarMaxSizeBytes())])))
            .toThrow(`头像不能超过 ${avatarMaxSizeMb()}MB`)
        expect(() => validateAvatarUpload(Buffer.from('GIF89a'))).toThrow('仅支持 JPEG / PNG / WebP 头像')
    })

    it('头像大小上限由 AVATAR_MAX_SIZE_MB 控制，非法值回退默认 5MB', () => {
        const previous = process.env.AVATAR_MAX_SIZE_MB
        try {
            delete process.env.AVATAR_MAX_SIZE_MB
            expect(avatarMaxSizeMb()).toBe(5)
            expect(avatarMaxSizeBytes()).toBe(5 * 1024 * 1024)

            process.env.AVATAR_MAX_SIZE_MB = '1'
            expect(avatarMaxSizeMb()).toBe(1)
            expect(() => validateAvatarUpload(Buffer.concat([PNG, Buffer.alloc(1024 * 1024)])))
                .toThrow('头像不能超过 1MB')

            process.env.AVATAR_MAX_SIZE_MB = '0'
            expect(avatarMaxSizeMb()).toBe(5)
            process.env.AVATAR_MAX_SIZE_MB = '21'
            expect(avatarMaxSizeMb()).toBe(5)
            process.env.AVATAR_MAX_SIZE_MB = 'not-a-number'
            expect(avatarMaxSizeMb()).toBe(5)
        } finally {
            if (previous === undefined) {
                delete process.env.AVATAR_MAX_SIZE_MB
            } else {
                process.env.AVATAR_MAX_SIZE_MB = previous
            }
        }
    })

    it('上传前要求 Content-Length，超限按配置提前拒绝', () => {
        const previous = process.env.AVATAR_MAX_SIZE_MB
        try {
            delete process.env.AVATAR_MAX_SIZE_MB
            const max = avatarMaxSizeBytes()
            expect(validateAvatarDeclaredLength(String(max + 1024 * 1024))).toBe(max + 1024 * 1024)
            expect(() => validateAvatarDeclaredLength(undefined)).toThrow('上传需要 Content-Length')
            expect(() => validateAvatarDeclaredLength('0')).toThrow('上传需要 Content-Length')
            try {
                validateAvatarDeclaredLength(null)
                expect.unreachable('缺少 Content-Length 应抛错')
            } catch (error) {
                expect((error as { statusCode?: number }).statusCode).toBe(411)
            }
            expect(() => validateAvatarDeclaredLength(String(max + 2 * 1024 * 1024))).toThrow('头像不能超过 5MB')

            process.env.AVATAR_MAX_SIZE_MB = '3'
            expect(() => validateAvatarDeclaredLength(String(5 * 1024 * 1024))).toThrow('头像不能超过 3MB')
        } finally {
            if (previous === undefined) {
                delete process.env.AVATAR_MAX_SIZE_MB
            } else {
                process.env.AVATAR_MAX_SIZE_MB = previous
            }
        }
    })

    it('保存、读取、覆盖与删除头像文件', async () => {
        await saveAvatar(USER_ID, JPEG, { dir })
        expect((await stat(join(dir, USER_ID))).isFile()).toBe(true)
        const first = await readAvatar(USER_ID, { dir })
        expect(first?.mime).toBe('image/jpeg')
        expect(first?.buffer.equals(JPEG)).toBe(true)

        await saveAvatar(USER_ID, PNG, { dir })
        const second = await readAvatar(USER_ID, { dir })
        expect(second?.mime).toBe('image/png')
        expect(second?.buffer.equals(PNG)).toBe(true)

        await deleteAvatar(USER_ID, { dir })
        expect(await readAvatar(USER_ID, { dir })).toBeNull()
        await expect(stat(join(dir, USER_ID))).rejects.toThrow()
        await expect(deleteAvatar(USER_ID, { dir })).resolves.toBeUndefined()
    })

    it('保存前剥离 JPEG 元数据', async () => {
        await saveAvatar(USER_ID, JPEG_WITH_EXIF, { dir })
        const stored = await readAvatar(USER_ID, { dir })
        expect(stored?.mime).toBe('image/jpeg')
        expect(stored?.buffer.includes(Buffer.from('secret-meta'))).toBe(false)
    })

    it('非法用户 ID 与路径穿越被拒绝', async () => {
        expect(resolveAvatarPath(dir, '../escape')).toBeNull()
        expect(resolveAvatarPath(dir, 'not-a-uuid')).toBeNull()
        expect(resolveAvatarPath(dir, USER_ID)).toBe(join(dir, USER_ID))
        await expect(saveAvatar('../escape', JPEG, { dir })).rejects.toMatchObject({ statusCode: 400 })
        expect(await readAvatar('../escape', { dir })).toBeNull()
    })

    it('未配置 AVATARS_DIR 时默认落在附件目录的 avatars 子目录', () => {
        const original = process.env.AVATARS_DIR
        const attachments = process.env.ATTACHMENTS_DIR
        try {
            delete process.env.AVATARS_DIR
            process.env.ATTACHMENTS_DIR = './data/custom-attachments'
            expect(avatarDir()).toBe(join(process.cwd(), 'data/custom-attachments', 'avatars'))
        } finally {
            if (original === undefined) {
                delete process.env.AVATARS_DIR
            } else {
                process.env.AVATARS_DIR = original
            }
            if (attachments === undefined) {
                delete process.env.ATTACHMENTS_DIR
            } else {
                process.env.ATTACHMENTS_DIR = attachments
            }
        }
    })
})
