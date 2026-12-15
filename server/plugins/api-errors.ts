import { STATUS_CODES } from 'node:http'
import { fallbackApiError, translateApiError } from '../../shared/api-errors'

const CJK = /[\u4e00-\u9fff]/
const PRINTABLE_ASCII = /^[\x20-\x7E]*$/

/**
 * 为 API 错误补稳定 code；en-US 请求把面向用户的中文 message 换成英文。
 * statusMessage 只保留标准 HTTP 原因短语，避免非 ASCII 状态文本触发 h3 警告。
 */
export default defineNitroPlugin((nitroApp) => {
    nitroApp.hooks.hook('error', (error, context) => {
        const h3Error = error as Error & { statusCode?: number, statusMessage?: string, data?: unknown }
        const statusCode = h3Error.statusCode ?? 500
        if (!h3Error.statusMessage || !PRINTABLE_ASCII.test(h3Error.statusMessage)) {
            h3Error.statusMessage = STATUS_CODES[statusCode] ?? 'Error'
        }

        const event = context.event
        if (!event || !event.path?.startsWith('/api/')) {
            return
        }
        const message = h3Error.message || h3Error.statusMessage || ''
        const entry = translateApiError(message) ?? fallbackApiError(statusCode)
        const original = h3Error.data
        const data: Record<string, unknown> = typeof original === 'object' && original !== null
            ? { ...(original as Record<string, unknown>) }
            : { original }
        // 服务层已有稳定 code（如 invite_invalid）时保留，插件只补缺失值。
        data.code ??= entry.code
        h3Error.data = data
        if (event.node.req.headers.cookie?.includes('caomei-todo-locale=en-US') && CJK.test(message)) {
            h3Error.message = entry.en
        }
    })
})
