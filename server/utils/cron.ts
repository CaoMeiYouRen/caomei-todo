import { timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { getEnv } from '../../shared/validation/env'

function matches(provided: string, expected: string): boolean {
    if (provided.length !== expected.length) {
        return false
    }
    return timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
}

/**
 * 校验外部 cron 的 Authorization: Bearer <CRON_SECRET>。
 */
export function assertCronSecret(event: H3Event): void {
    const expected = getEnv().CRON_SECRET
    if (!expected) {
        throw createError({ statusCode: 503, statusMessage: 'CRON_SECRET 未配置' })
    }
    const header = getHeader(event, 'authorization') ?? ''
    const provided = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : ''
    if (!matches(provided, expected)) {
        throw createError({ statusCode: 401, statusMessage: '无效的 CRON_SECRET' })
    }
}
