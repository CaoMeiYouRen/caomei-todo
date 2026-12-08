import { afterEach, describe, expect, it } from 'vitest'
import { checkInviteRedeemRate, resetInviteRedeemRate } from '../../../server/utils/invite-rate-limit'

afterEach(() => {
    resetInviteRedeemRate()
})

describe('邀请兑换限流', () => {
    it('同一用户 + IP 每分钟最多 10 次，超限返回 429 且带稳定 code', () => {
        const now = 1_000_000
        for (let index = 0; index < 10; index += 1) {
            expect(() => checkInviteRedeemRate({ userId: 'user-1', ip: '1.1.1.1', now })).not.toThrow()
        }
        expect(() => checkInviteRedeemRate({ userId: 'user-1', ip: '1.1.1.1', now }))
            .toThrow(expect.objectContaining({ statusCode: 429, data: { code: 'invite_rate_limited' } }))
    })

    it('轮换 IP 也受用户维度限制', () => {
        const now = 1_000_000
        for (let index = 0; index < 10; index += 1) {
            checkInviteRedeemRate({ userId: 'user-1', ip: `10.0.0.${index}`, now })
        }
        expect(() => checkInviteRedeemRate({ userId: 'user-1', ip: '10.0.0.99', now }))
            .toThrow(expect.objectContaining({ statusCode: 429 }))
    })

    it('新窗口与不同用户互不影响', () => {
        for (let index = 0; index < 10; index += 1) {
            checkInviteRedeemRate({ userId: 'user-1', ip: '1.1.1.1', now: 1_000_000 })
        }
        expect(() => checkInviteRedeemRate({ userId: 'user-2', ip: '2.2.2.2', now: 1_000_000 })).not.toThrow()
        expect(() => checkInviteRedeemRate({ userId: 'user-1', ip: '1.1.1.1', now: 1_061_000 })).not.toThrow()
    })
})
