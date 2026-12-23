import { describe, expect, it } from 'vitest'
import { evaluatePushCapability } from '../../../shared/push/capability'

const base = {
    serviceWorker: true,
    pushManager: true,
    notification: true,
    permission: 'default' as const,
    standalone: false,
}

describe('推送能力矩阵', () => {
    it('缺少任一 Web Push API 即不支持', () => {
        for (const patch of [{ serviceWorker: false }, { pushManager: false }, { notification: false }]) {
            const capability = evaluatePushCapability({ ...base, ...patch })
            expect(capability.mode).toBe('unsupported')
            expect(capability.canSubscribe).toBe(false)
            expect(capability.needsBrowserSettings).toBe(false)
        }
    })

    it('权限未授权时可发起订阅', () => {
        const capability = evaluatePushCapability(base)
        expect(capability).toMatchObject({ mode: 'prompt', canSubscribe: true, needsBrowserSettings: false })
    })

    it('权限已授权时可订阅', () => {
        const capability = evaluatePushCapability({ ...base, permission: 'granted' })
        expect(capability).toMatchObject({ mode: 'granted', canSubscribe: true })
    })

    it('权限被拒绝时提示去浏览器设置，不给无效订阅入口', () => {
        const capability = evaluatePushCapability({ ...base, permission: 'denied' })
        expect(capability).toMatchObject({ mode: 'denied', canSubscribe: false, needsBrowserSettings: true })
    })

    it('已安装 PWA 时不再提示安装', () => {
        expect(evaluatePushCapability({ ...base, standalone: true }).suggestInstall).toBe(false)
        expect(evaluatePushCapability(base).suggestInstall).toBe(true)
    })

    it('非 HTTPS 安全上下文不可订阅并标记 insecureContext', () => {
        const capability = evaluatePushCapability({ ...base, permission: 'granted', secureContext: false })
        expect(capability).toMatchObject({
            mode: 'unsupported',
            pushSupported: false,
            insecureContext: true,
            canSubscribe: false,
        })
    })
})
