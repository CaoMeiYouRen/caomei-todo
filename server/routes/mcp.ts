import { createMcpHandler } from '@modelcontextprotocol/server'
import { getRequestProtocol, sendWebResponse, toWebRequest } from 'h3'
import { createMcpServer } from '../../packages/mcp-server/src/server'
import { HttpTodoApi } from '../../packages/mcp-server/src/api'
import { getEnv } from '../../shared/validation/env'
import { getDataSource } from '../database'
import { authenticateAgentToken, parseBearerToken } from '../utils/agent-auth'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

function isLoopback(hostname: string): boolean {
    return LOOPBACK_HOSTS.has(hostname)
}

/**
 * MCP HTTP 端点：Bearer 鉴权后复用 stdio 的工具实现，工具内部再走 REST API。
 */
export default defineEventHandler(async (event) => {
    const token = parseBearerToken(getHeader(event, 'authorization'))
    const dataSource = await getDataSource()
    await authenticateAgentToken(dataSource, token)

    const request = toWebRequest(event)
    const url = new URL(request.url)
    const protocol = getRequestProtocol(event)
    if (protocol !== 'https' && !isLoopback(url.hostname)) {
        throw createError({
            statusCode: 426,
            statusMessage: 'MCP HTTP 生产环境必须使用 HTTPS（localhost 例外）',
        })
    }

    const env = getEnv()
    const baseUrl = env.MCP_HTTP_BASE ?? env.APP_URL
    const handler = createMcpHandler(() => createMcpServer(new HttpTodoApi({
        baseUrl,
        token: token!,
    })))
    const response = await handler.fetch(request)
    return sendWebResponse(event, response)
})
