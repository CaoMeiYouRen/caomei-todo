import { describe, expect, it } from 'vitest'
import { parseEnv } from '../../../shared/validation/env'

const valid = {
    NODE_ENV: 'test',
    DATABASE_URL: 'sqlite://./data/test.sqlite',
    SESSION_SECRET: 'x'.repeat(32),
    ALLOW_REGISTRATION: 'false',
}

describe('env schema', () => {
    it('接受最小合法配置', () => {
        const env = parseEnv(valid)
        expect(env.NODE_ENV).toBe('test')
        expect(env.ALLOW_REGISTRATION).toBe(false)
        expect(env.PORT).toBe(3000)
        expect(env.AVATARS_DIR).toBe('./data/attachments/avatars')
        expect(env.AVATAR_MAX_SIZE_MB).toBe(5)
    })

    it('AVATAR_MAX_SIZE_MB 接受 1–20 的整数，越界或非整数失败', () => {
        expect(parseEnv({ ...valid, AVATAR_MAX_SIZE_MB: '10' }).AVATAR_MAX_SIZE_MB).toBe(10)
        expect(() => parseEnv({ ...valid, AVATAR_MAX_SIZE_MB: '0' })).toThrow('AVATAR_MAX_SIZE_MB')
        expect(() => parseEnv({ ...valid, AVATAR_MAX_SIZE_MB: '21' })).toThrow('AVATAR_MAX_SIZE_MB')
        expect(() => parseEnv({ ...valid, AVATAR_MAX_SIZE_MB: '1.5' })).toThrow('AVATAR_MAX_SIZE_MB')
    })

    it('接受布尔与字符串形式的 ALLOW_REGISTRATION', () => {
        expect(parseEnv({ ...valid, ALLOW_REGISTRATION: true }).ALLOW_REGISTRATION).toBe(true)
        expect(parseEnv({ ...valid, ALLOW_REGISTRATION: '1' }).ALLOW_REGISTRATION).toBe(true)
        expect(parseEnv({ ...valid, ALLOW_REGISTRATION: 'false' }).ALLOW_REGISTRATION).toBe(false)
    })

    it('拒绝非 SQLite 数据库', () => {
        expect(() => parseEnv({ ...valid, DATABASE_URL: 'postgres://localhost/db' }))
            .toThrow('DATABASE_URL 一期只接受 sqlite://')
    })

    it('拒绝过短的 SESSION_SECRET', () => {
        expect(() => parseEnv({ ...valid, SESSION_SECRET: 'short' }))
            .toThrow('SESSION_SECRET 至少需要 32 个字符')
    })

    it('缺少 SESSION_SECRET 时失败', () => {
        const withoutSecret: Record<string, unknown> = { ...valid }
        delete withoutSecret.SESSION_SECRET
        expect(() => parseEnv(withoutSecret)).toThrow('SESSION_SECRET')
    })

    it('CRON_SECRET 可省略，但提供时必须足够长', () => {
        expect(parseEnv(valid).CRON_SECRET).toBeUndefined()
        expect(() => parseEnv({ ...valid, CRON_SECRET: 'short' })).toThrow('CRON_SECRET')
    })
})
