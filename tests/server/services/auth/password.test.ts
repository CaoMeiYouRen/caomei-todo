import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../../../../server/services/auth/password'

describe('password hashing', () => {
    it('哈希后可验证，错误密码失败', async () => {
        const hash = await hashPassword('correct-horse-battery')
        expect(hash.startsWith('scrypt$')).toBe(true)
        expect(await verifyPassword('correct-horse-battery', hash)).toBe(true)
        expect(await verifyPassword('wrong-password', hash)).toBe(false)
    })

    it('同一密码每次生成不同哈希', async () => {
        const first = await hashPassword('same-password')
        const second = await hashPassword('same-password')
        expect(first).not.toBe(second)
    })

    it('拒绝格式非法的哈希', async () => {
        expect(await verifyPassword('anything', 'not-a-hash')).toBe(false)
        expect(await verifyPassword('anything', 'scrypt$bad')).toBe(false)
    })
})
