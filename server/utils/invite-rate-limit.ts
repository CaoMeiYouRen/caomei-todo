import { createError } from 'h3'

const RATE_WINDOW_MS = 60_000
const RATE_MAX_ATTEMPTS = 10
const userWindows = new Map<string, { startedAt: number, count: number }>()
const ipWindows = new Map<string, { startedAt: number, count: number }>()

export interface InviteRedeemLimitInput {
    userId: string
    ip: string
    now?: number
}

/**
 * 邀请码兑换限流：同一用户 + IP 每分钟 10 次。
 *
 * 进程内固定窗口；多实例部署时二期改为共享存储。
 */
function countFor(map: Map<string, { startedAt: number, count: number }>, key: string, now: number): number {
    const current = map.get(key)
    if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
        map.set(key, { startedAt: now, count: 1 })
        return 1
    }
    current.count += 1
    return current.count
}

export function checkInviteRedeemRate(input: InviteRedeemLimitInput): void {
    const now = input.now ?? Date.now()
    // 用户维度为主，IP 维度为辅：单独伪造 X-Forwarded-For 仍受用户维度限制。
    const userCount = countFor(userWindows, input.userId, now)
    const ipCount = countFor(ipWindows, input.ip, now)
    if (userCount > RATE_MAX_ATTEMPTS || ipCount > RATE_MAX_ATTEMPTS) {
        throw createError({
            statusCode: 429,
            statusMessage: '尝试过于频繁，请稍后再试',
            data: { code: 'invite_rate_limited' },
        })
    }
}

export function resetInviteRedeemRate(): void {
    userWindows.clear()
    ipWindows.clear()
}

export function pruneInviteRateWindows(now = Date.now()): void {
    for (const map of [userWindows, ipWindows]) {
        if (map.size < 5_000) {
            continue
        }
        for (const [key, window] of map) {
            if (now - window.startedAt >= RATE_WINDOW_MS) {
                map.delete(key)
            }
        }
    }
}
