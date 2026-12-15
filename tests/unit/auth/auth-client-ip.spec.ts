import { describe, expect, it } from 'vitest'
import { ensureClientIpHeader } from '../../../server/utils/auth-client-ip'

describe('better-auth 客户端 IP 请求头', () => {
    it('已有 X-Forwarded-For 时不改写', () => {
        const headers = new Headers({ 'x-forwarded-for': '203.0.113.9' })
        ensureClientIpHeader(headers, '127.0.0.1')
        expect(headers.get('x-forwarded-for')).toBe('203.0.113.9')
    })

    it('缺少 X-Forwarded-For 时用连接地址补齐并保留其它请求头', () => {
        const headers = new Headers({ 'content-type': 'application/json' })
        ensureClientIpHeader(headers, '::ffff:127.0.0.1')
        expect(headers.get('x-forwarded-for')).toBe('::ffff:127.0.0.1')
        expect(headers.get('content-type')).toBe('application/json')
    })

    it('空白转发头按缺失处理；无连接地址时不补', () => {
        const headers = new Headers({ 'x-forwarded-for': '   ' })
        ensureClientIpHeader(headers, '127.0.0.1')
        expect(headers.get('x-forwarded-for')).toBe('127.0.0.1')

        const withoutIp = new Headers()
        ensureClientIpHeader(withoutIp, undefined)
        expect(withoutIp.has('x-forwarded-for')).toBe(false)
        ensureClientIpHeader(withoutIp, '   ')
        expect(withoutIp.has('x-forwarded-for')).toBe(false)
    })
})
