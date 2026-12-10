import { describe, expect, it } from 'vitest'

const baseUrl = process.env.INTEGRATION_BASE_URL ?? ''

function url(path: string): string {
    return `${baseUrl}${path}`
}

describe('HTTP 表面', () => {
    it('健康检查返回数据库可用', async () => {
        const response = await fetch(url('/api/health'))
        expect(response.status).toBe(200)
        const body = await response.json() as { status: string, db: string }
        expect(body.status).toBe('ok')
        expect(body.db).toBe('up')
    })

    it('登录页可渲染', async () => {
        const response = await fetch(url('/login'))
        expect(response.status).toBe(200)
        expect(response.headers.get('content-type')).toContain('text/html')
    })

    it('未登录访问业务 API 返回 401', async () => {
        const response = await fetch(url('/api/lists'))
        expect(response.status).toBe(401)
    })

    it('首用户引导状态可查询', async () => {
        const response = await fetch(url('/api/setup-status'))
        expect(response.status).toBe(200)
        const body = await response.json() as { allowRegistration: unknown }
        expect(typeof body.allowRegistration).toBe('boolean')
    })

    it('MCP 端点无 Bearer 令牌时拒绝', async () => {
        const response = await fetch(url('/mcp'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
        expect(response.status).toBe(401)
    })
})
