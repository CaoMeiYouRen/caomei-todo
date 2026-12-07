import { McpServer } from '@modelcontextprotocol/server'
import type { TodoApi } from './api'
import { registerTools } from './tools'

export interface ServerInfo {
    name: string
    version: string
}

/**
 * 创建 MCP server；只注册固定 7 个工具。
 */
export function createMcpServer(
    api: TodoApi,
    info: ServerInfo = { name: 'caomei-todo', version: '0.1.0' },
): McpServer {
    const server = new McpServer(info)
    registerTools(server, api)
    return server
}
