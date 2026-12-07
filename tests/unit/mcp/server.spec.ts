import { Client } from '@modelcontextprotocol/client'
import { InMemoryTransport } from '@modelcontextprotocol/server'
import { describe, expect, it, vi } from 'vitest'
import type { TodoApi } from '../../../packages/mcp-server/src/api'
import { createMcpServer } from '../../../packages/mcp-server/src/server'
import { TOOL_NAMES } from '../../../packages/mcp-server/src/tools'

function createStubApi(): TodoApi {
    return {
        listTasks: vi.fn().mockResolvedValue([{ id: 'task-1', title: '任务' }]),
        createTask: vi.fn().mockResolvedValue({ id: 'task-2', title: '新任务' }),
        updateTask: vi.fn().mockResolvedValue({ id: 'task-1', title: '更新' }),
        completeTask: vi.fn().mockResolvedValue({ status: 'awaiting_human' }),
        searchTasks: vi.fn().mockResolvedValue([]),
        agenda: vi.fn().mockResolvedValue('今天 1 条，无逾期'),
        listsOverview: vi.fn().mockResolvedValue({ lists: [] }),
    }
}

async function connect(api: TodoApi = createStubApi()) {
    const server = createMcpServer(api)
    const client = new Client({ name: 'test-client', version: '0.0.0' })
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
    ])
    return { server, client, api }
}

describe('MCP server 工具注册表', () => {
    it('stdio / 内存传输均暴露固定 7 个工具', async () => {
        const { server, client } = await connect()
        const { tools } = await client.listTools()
        expect(tools.map((tool) => tool.name).sort()).toEqual([...TOOL_NAMES].sort())
        expect(tools).toHaveLength(7)

        await client.close()
        await server.close()
    })

    it('工具调用转发到 REST 客户端', async () => {
        const { server, client, api } = await connect()
        const result = await client.callTool({
            name: 'tasks_create',
            arguments: { clientRequestId: 'req-1', title: '新任务' },
        })
        expect(api.createTask).toHaveBeenCalledWith(expect.objectContaining({
            clientRequestId: 'req-1',
            title: '新任务',
        }))
        expect(result.content).toEqual([
            { type: 'text', text: JSON.stringify({ id: 'task-2', title: '新任务' }, null, 2) },
        ])

        await client.close()
        await server.close()
    })

    it('未知工具返回结构化错误', async () => {
        const { server, client } = await connect()
        await expect(client.callTool({ name: 'unknown_tool', arguments: {} }))
            .rejects.toThrow('Tool unknown_tool not found')

        await client.close()
        await server.close()
    })
})
