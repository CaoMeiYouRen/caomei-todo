import { logEvent } from '../utils/log'

/**
 * 高频轮询 / 健康检查成功时降到 debug，避免 info 日志被刷屏。
 */
const QUIET_API_PATHS = new Set([
    '/api/health',
    '/api/internal/tick',
    '/api/sync/pull',
    '/api/sync/stream',
])

/**
 * API 访问日志：只记录方法、路径与状态，不落 query / cookie / 请求体。
 */
export default defineEventHandler((event) => {
    const path = (event.path.split('?')[0] ?? '/') || '/'
    if (!path.startsWith('/api/')) {
        return
    }
    const method = event.node.req.method ?? 'GET'
    const startedAt = performance.now()
    event.node.res.once('finish', () => {
        const status = event.node.res.statusCode
        const durationMs = Math.round(performance.now() - startedAt)
        let level: 'debug' | 'info' | 'warn' | 'error' = 'info'
        if (status >= 500) {
            level = 'error'
        } else if (status >= 400) {
            level = 'warn'
        } else if (QUIET_API_PATHS.has(path)) {
            level = 'debug'
        }
        logEvent(level, 'http', `${method} ${path} ${status}`, {
            method,
            path,
            status,
            durationMs,
        })
    })
})
