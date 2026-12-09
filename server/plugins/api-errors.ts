import { fallbackApiError, translateApiError } from '../../shared/api-errors'

/**
 * 为 API 错误补稳定 code；en-US 请求把面向用户的 Chinese statusMessage 换成英文。
 * 日志与内部 cron 不经过这里。
 */
export default defineNitroPlugin((nitroApp) => {
    nitroApp.hooks.hook('error', (error, context) => {
        const event = context.event
        if (!event || !event.path?.startsWith('/api/')) {
            return
        }
        const h3Error = error as Error & { statusCode?: number, statusMessage?: string, data?: unknown }
        const message = h3Error.statusMessage ?? h3Error.message ?? ''
        const entry = translateApiError(message) ?? fallbackApiError(h3Error.statusCode ?? 500)
        const original = h3Error.data
        const data: Record<string, unknown> = typeof original === 'object' && original !== null
            ? { ...(original as Record<string, unknown>) }
            : { original }
        // 服务层已有稳定 code（如 invite_invalid）时保留，插件只补缺失值。
        data.code ??= entry.code
        h3Error.data = data
        if (event.node.req.headers.cookie?.includes('caomei-todo-locale=en-US') && /[\u4e00-\u9fff]/.test(message)) {
            h3Error.statusMessage = entry.en
            h3Error.message = entry.en
        }
    })
})
