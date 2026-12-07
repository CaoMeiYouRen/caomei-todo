import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { createError } from 'h3'
import { getEnv } from '../../../shared/validation/env'

const TOKEN_PREFIX = 'mcp_'
const SECRET_BYTES = 32
const MIN_SECRET_LENGTH = 16

/**
 * 生成 `mcp_<agentId>_<secret>`；明文只在创建 / 轮换时返回一次。
 */
export function generateAgentToken(agentId: string): string {
    if (!agentId) {
        throw new Error('agentId 不能为空')
    }
    const secret = randomBytes(SECRET_BYTES).toString('base64url')
    return `${TOKEN_PREFIX}${agentId}_${secret}`
}

/**
 * 解析 token 中的 agentId；格式不合法返回 null。
 *
 * agentId 为 UUID（不含下划线），secret 允许 base64url 中的下划线。
 */
export function parseAgentToken(token: string): { agentId: string, secret: string } | null {
    if (!token.startsWith(TOKEN_PREFIX)) {
        return null
    }
    const rest = token.slice(TOKEN_PREFIX.length)
    const separator = rest.indexOf('_')
    if (separator <= 0) {
        return null
    }
    const agentId = rest.slice(0, separator)
    const secret = rest.slice(separator + 1)
    if (!agentId || secret.length < MIN_SECRET_LENGTH) {
        return null
    }
    return { agentId, secret }
}

function pepper(): string {
    const value = getEnv().MCP_TOKEN_PEPPER
    if (!value) {
        throw createError({ statusCode: 503, statusMessage: 'MCP_TOKEN_PEPPER 未配置' })
    }
    return value
}

/**
 * HMAC-SHA256 + pepper 哈希；数据库中只保存该值。
 */
export function hashAgentToken(token: string, secret = pepper()): string {
    return createHmac('sha256', secret).update(token).digest('hex')
}

/**
 * 常量时间比对哈希；长度不一致直接返回 false。
 */
export function verifyAgentTokenHash(expected: string, actual: string): boolean {
    const expectedBuffer = Buffer.from(expected)
    const actualBuffer = Buffer.from(actual)
    if (expectedBuffer.length !== actualBuffer.length) {
        return false
    }
    return timingSafeEqual(expectedBuffer, actualBuffer)
}
