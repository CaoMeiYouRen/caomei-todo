import { existsSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { $fetch, setup } from '@nuxt/test-utils/e2e'

const databaseFile = resolve('.data/test-health.sqlite')
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = `sqlite://${databaseFile}`
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef'

if (existsSync(databaseFile)) {
    unlinkSync(databaseFile)
}

await setup({ server: true })

afterAll(() => {
    if (existsSync(databaseFile)) {
        unlinkSync(databaseFile)
    }
})

describe('GET /api/health', () => {
    it('返回应用与数据库状态', async () => {
        const response = await $fetch('/api/health')
        expect(response).toEqual({
            status: 'ok',
            db: 'up',
        })
    })
})
