import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { HttpTodoApi } from './api'
import { createMcpServer } from './server'

const baseUrl = process.env.CAOMEI_TODO_API_URL ?? 'http://localhost:3000'
const token = process.env.CAOMEI_TODO_AGENT_TOKEN

if (!token) {
    console.error('[caomei-todo-mcp] 缺少 CAOMEI_TODO_AGENT_TOKEN')
    process.exit(1)
}

serveStdio(() => createMcpServer(new HttpTodoApi({ baseUrl, token })))
console.error(`[caomei-todo-mcp] stdio 已启动，REST 地址 ${baseUrl}`)
