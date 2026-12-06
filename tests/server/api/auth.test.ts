import { existsSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { $fetch, setup, url } from '@nuxt/test-utils/e2e'
import { closeDatabase } from '../../../server/database'
import { createUser } from '../../../server/services/auth/users'

const databaseFile = resolve('.data/test-auth.sqlite')
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = `sqlite://${databaseFile}`
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef'

if (existsSync(databaseFile)) {
    unlinkSync(databaseFile)
}

await createUser({ username: 'admin', password: 'admin-test-password' })
await setup({ server: true })

afterAll(async () => {
    await closeDatabase()
    if (existsSync(databaseFile)) {
        unlinkSync(databaseFile)
    }
})

describe('auth API', () => {
    it('未登录访问 session 返回 401', async () => {
        await expect($fetch('/api/auth/session')).rejects.toMatchObject({ statusCode: 401 })
    })

    it('错误密码返回 401 且不泄露用户是否存在', async () => {
        await expect($fetch('/api/auth/login', {
            method: 'POST',
            body: { username: 'admin', password: 'wrong-password' },
        })).rejects.toMatchObject({ statusCode: 401 })

        await expect($fetch('/api/auth/login', {
            method: 'POST',
            body: { username: 'nobody', password: 'wrong-password' },
        })).rejects.toMatchObject({ statusCode: 401 })
    })

    it('登录后可读取 session，退出后失效', async () => {
        const loginUrl = await url('/api/auth/login')
        const login = await fetch(loginUrl, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'admin-test-password' }),
        })
        expect(login.status).toBe(200)
        const cookie = login.headers.get('set-cookie')?.split(';')[0]
        expect(cookie).toBeTruthy()

        const session = await $fetch('/api/auth/session', {
            headers: { cookie: cookie ?? '' },
        })
        expect(session.user.username).toBe('admin')

        await $fetch('/api/auth/logout', {
            method: 'POST',
            headers: { cookie: cookie ?? '' },
        })

        await expect($fetch('/api/auth/session', {
            headers: { cookie: cookie ?? '' },
        })).rejects.toMatchObject({ statusCode: 401 })
    })
})
