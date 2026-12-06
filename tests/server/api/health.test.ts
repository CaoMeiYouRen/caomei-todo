import { existsSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { $fetch, setup } from '@nuxt/test-utils/e2e'

const databaseFile = resolve('.data/test-health.sqlite')
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = `sqlite://${databaseFile}`
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef'
process.env.CRON_SECRET = 'test-cron-secret-0123456789'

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
        expect(response).toMatchObject({
            status: 'ok',
            db: 'up',
        })
        expect(response).toHaveProperty('lastTickAt')
    })
})

describe('POST /api/internal/tick', () => {
    it('缺少密钥返回 401', async () => {
        await expect($fetch('/api/internal/tick', { method: 'POST' }))
            .rejects.toMatchObject({ statusCode: 401 })
    })

    it('错误密钥返回 401', async () => {
        await expect($fetch('/api/internal/tick', {
            method: 'POST',
            headers: { authorization: 'Bearer wrong-secret-0123456789' },
        })).rejects.toMatchObject({ statusCode: 401 })
    })

    it('正确密钥返回 tick 计数', async () => {
        const response = await $fetch('/api/internal/tick', {
            method: 'POST',
            headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
        })
        expect(response).toMatchObject({
            scanned: 0,
            claimed: 0,
            sent: 0,
            failed: 0,
        })
    })
})
