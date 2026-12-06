import { afterAll, describe, expect, it } from 'vitest'
import { closeDatabase } from '../../../../server/database'
import { authenticate, countUsers, createUser } from '../../../../server/services/auth/users'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'sqlite://:memory:'
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef'

afterAll(async () => {
    await closeDatabase()
})

describe('auth users', () => {
    it('创建用户并校验密码', async () => {
        const user = await createUser({ username: 'alice', password: 'correct-horse-battery' })
        expect(user.username).toBe('alice')
        expect(await countUsers()).toBe(1)

        const authenticated = await authenticate('alice', 'correct-horse-battery')
        expect(authenticated?.id).toBe(user.id)

        expect(await authenticate('alice', 'wrong-password')).toBeNull()
        expect(await authenticate('nobody', 'correct-horse-battery')).toBeNull()
    })

    it('拒绝重复用户名', async () => {
        await expect(createUser({ username: 'alice', password: 'another-password' }))
            .rejects.toThrow('用户名已存在')
    })

    it('拒绝过短密码', async () => {
        await expect(createUser({ username: 'bob', password: 'short' }))
            .rejects.toThrow('密码至少 8 位')
    })
})
