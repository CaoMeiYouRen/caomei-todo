import { createError, type H3Event } from 'h3'

/**
 * 读取客户端本地日期（YYYY-MM-DD）；缺省回退服务器本地日期。
 */
export function readTodayQuery(event: H3Event): string {
    const query = getQuery(event)
    const raw = typeof query.today === 'string' ? query.today : ''
    if (!raw) {
        const now = new Date()
        const month = String(now.getMonth() + 1).padStart(2, '0')
        const day = String(now.getDate()).padStart(2, '0')
        return `${now.getFullYear()}-${month}-${day}`
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        throw createError({ statusCode: 400, statusMessage: 'today 需为 YYYY-MM-DD' })
    }
    return raw
}
