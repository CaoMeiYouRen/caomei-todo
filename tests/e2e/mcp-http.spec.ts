import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { expect, test } from '@playwright/test'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000'

interface ToolResult {
    content: Array<{ type: string, text?: string }>
}

function parseToolResult<T>(result: unknown): T {
    const content = (result as ToolResult).content[0]
    return JSON.parse(content?.text ?? 'null') as T
}

test('MCP HTTP：7 工具端到端与 scope 校验', async ({ page }) => {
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
        data: { name: `MCP HTTP ${suffix}`, scopes: ['tasks:read', 'tasks:write', 'lists:read'] },
    })).json() as { id: string, token: string }
    const readOnly = await (await page.request.post('/api/agents', {
        data: { name: `MCP 只读 ${suffix}`, scopes: ['tasks:read'] },
    })).json() as { id: string, token: string }

    const list = await (await page.request.post('/api/lists', {
        data: { name: `MCP 列表 ${suffix}` },
    })).json() as { id: string }
    const task = await (await page.request.post(`/api/lists/${list.id}/tasks`, {
        data: { title: `MCP 调研 ${suffix}` },
    })).json() as { id: string }
    await page.request.post(`/api/tasks/${task.id}/assign`, { data: { agentId: agent.id } })

    const client = new Client({ name: 'e2e-mcp', version: '0.0.0' })
    const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${agent.token}` } },
    })

    try {
        await client.connect(transport)
        const { tools } = await client.listTools()
        expect(tools).toHaveLength(7)

        const listed = parseToolResult<Array<{ id: string }>>(await client.callTool({
            name: 'tasks_list',
            arguments: { listId: list.id },
        }))
        expect(listed.map((item) => item.id)).toContain(task.id)

        const updated = parseToolResult<{ title: string }>(await client.callTool({
            name: 'tasks_update',
            arguments: {
                taskId: task.id,
                title: `MCP 更新 ${suffix}`,
                artifacts: [{ kind: 'summary', label: '摘要', location: '结论' }],
            },
        }))
        expect(updated.title).toBe(`MCP 更新 ${suffix}`)

        const completed = parseToolResult<{ status: string }>(await client.callTool({
            name: 'tasks_complete',
            arguments: { taskId: task.id },
        }))
        expect(completed.status).toBe('awaiting_human')

        const first = parseToolResult<{ id: string }>(await client.callTool({
            name: 'tasks_create',
            arguments: { clientRequestId: `req-${suffix}`, title: `MCP 新任务 ${suffix}`, listId: list.id },
        }))
        const second = parseToolResult<{ id: string }>(await client.callTool({
            name: 'tasks_create',
            arguments: { clientRequestId: `req-${suffix}`, title: `MCP 新任务 ${suffix}`, listId: list.id },
        }))
        expect(second.id).toBe(first.id)

        const searched = parseToolResult<Array<{ id: string }>>(await client.callTool({
            name: 'tasks_search',
            arguments: { query: suffix },
        }))
        expect(searched.map((item) => item.id)).toContain(first.id)

        const agendaResult = await client.callTool({
            name: 'tasks_agenda',
            arguments: {},
        }) as ToolResult
        expect(agendaResult.content[0]?.text).toContain('今天')

        const overview = parseToolResult<{ lists: Array<{ id: string }> }>(await client.callTool({
            name: 'lists_overview',
            arguments: {},
        }))
        expect(overview.lists.map((item) => item.id)).toContain(list.id)

        const forbidden = await page.request.post('/api/agent/tasks', {
            headers: { Authorization: `Bearer ${readOnly.token}` },
            data: { clientRequestId: `read-${suffix}`, title: '越权创建' },
        })
        expect(forbidden.status()).toBe(403)

        const audit = await (await page.request.get('/api/ai/audit?limit=200')).json() as Array<{ action: string, meta: Record<string, unknown> }>
        const actions = audit.map((entry) => entry.action)
        for (const action of ['tasks_list', 'tasks_update', 'tasks_complete', 'tasks_create', 'tasks_search', 'tasks_agenda', 'lists_overview']) {
            expect(actions).toContain(action)
        }
        expect(JSON.stringify(audit)).not.toContain(`MCP 新任务 ${suffix}`)
        expect(audit.find((entry) => entry.action === 'tasks_list')?.meta.outcome).toBe('succeeded')
    } finally {
        await client.close().catch(() => undefined)
        await page.request.delete(`/api/tasks/${task.id}`).catch(() => undefined)
        await page.request.delete(`/api/lists/${list.id}`).catch(() => undefined)
        await page.request.delete(`/api/agents/${agent.id}`).catch(() => undefined)
        await page.request.delete(`/api/agents/${readOnly.id}`).catch(() => undefined)
    }
})
