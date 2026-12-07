import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { expect, test } from '@playwright/test'

const BASE_URL = 'http://127.0.0.1:3000'

test('MCP HTTP：无 token 401，有效 token 暴露 7 工具', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    const anonymous = await page.request.post('/mcp', {
        data: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
    })
    expect(anonymous.status()).toBe(401)

    const suffix = Date.now().toString(36)
    const agent = await (await page.request.post('/api/agents', {
        data: { name: `MCP HTTP ${suffix}`, scopes: ['tasks:read', 'tasks:write'] },
    })).json() as { id: string, token: string }

    const client = new Client({ name: 'e2e-mcp', version: '0.0.0' })
    const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${agent.token}` } },
    })

    try {
        await client.connect(transport)
        const { tools } = await client.listTools()
        expect(tools).toHaveLength(7)
        expect(tools.map((tool) => tool.name).sort()).toEqual([
            'lists_overview',
            'tasks_agenda',
            'tasks_complete',
            'tasks_create',
            'tasks_list',
            'tasks_search',
            'tasks_update',
        ])
    } finally {
        await client.close().catch(() => undefined)
        await page.request.delete(`/api/agents/${agent.id}`)
    }
})
