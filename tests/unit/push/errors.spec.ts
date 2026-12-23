import { describe, expect, it } from 'vitest'
import {
    classifyPushSubscriptionError,
    PushSubscriptionError,
    PUSH_SUBSCRIPTION_ERROR_MESSAGES,
    withPushTimeout,
} from '../../../shared/push/errors'

describe('Web Push 订阅错误分类', () => {
    it('浏览器推送服务错误归类为可重试的明确提示，不直接暴露原始英文', () => {
        for (const error of [
            new DOMException('Registration failed - push service error', 'AbortError'),
            new Error('Registration failed - push service error'),
        ]) {
            const result = classifyPushSubscriptionError(error)
            expect(result.code).toBe('push-service-unavailable')
            expect(result.retryable).toBe(true)
            expect(result.message).toContain('浏览器推送服务不可用')
            expect(result.message).toContain('外部通道')
            expect(result.message).not.toBe('Registration failed - push service error')
        }
    })

    it('区分权限、HTTPS、VAPID 与 Service Worker 错误', () => {
        expect(classifyPushSubscriptionError(new DOMException('Registration failed - permission denied', 'NotAllowedError')))
            .toMatchObject({ code: 'permission-denied', retryable: false })
        expect(classifyPushSubscriptionError(new DOMException('Only secure origins are allowed', 'SecurityError')))
            .toMatchObject({ code: 'insecure-context', retryable: false })
        expect(classifyPushSubscriptionError(new DOMException('The applicationServerKey is not valid', 'InvalidAccessError')))
            .toMatchObject({ code: 'vapid-invalid', retryable: false })
        expect(classifyPushSubscriptionError(new Error('Registration failed - no active Service Worker')))
            .toMatchObject({ code: 'service-worker', retryable: true })
        expect(classifyPushSubscriptionError(new PushSubscriptionError('service-worker-timeout')))
            .toMatchObject({ code: 'service-worker-timeout', retryable: true })
        expect(classifyPushSubscriptionError(new PushSubscriptionError('api-timeout')))
            .toMatchObject({ code: 'api-timeout', retryable: true, message: PUSH_SUBSCRIPTION_ERROR_MESSAGES['api-timeout'] })
        expect(classifyPushSubscriptionError(new DOMException('Push API unavailable', 'NotSupportedError')))
            .toMatchObject({ code: 'unsupported', retryable: false })
        expect(classifyPushSubscriptionError(new DOMException('The operation was aborted', 'AbortError')))
            .toMatchObject({ code: 'push-service-unavailable', retryable: true })
    })

    it('区分服务端 VAPID 缺失、登录过期、服务端错误与网络错误', () => {
        const vapidMissing = Object.assign(new Error('Web Push 未配置 VAPID 密钥'), { statusCode: 503 })
        expect(classifyPushSubscriptionError(vapidMissing)).toMatchObject({ code: 'vapid-missing', retryable: false })
        const unauth = Object.assign(new Error('请先登录'), { statusCode: 401 })
        expect(classifyPushSubscriptionError(unauth)).toMatchObject({ code: 'auth-required', retryable: false })
        const server = Object.assign(new Error('Internal Server Error'), { response: { status: 500 } })
        expect(classifyPushSubscriptionError(server)).toMatchObject({ code: 'server', retryable: true })
        expect(classifyPushSubscriptionError(new TypeError('Failed to fetch'))).toMatchObject({ code: 'network', retryable: true })
        expect(classifyPushSubscriptionError(new Error('request timed out'))).toMatchObject({ code: 'timeout', retryable: true })
        expect(classifyPushSubscriptionError(new Error('something odd'))).toMatchObject({ code: 'unknown', retryable: true })
        expect(classifyPushSubscriptionError(null)).toMatchObject({ code: 'unknown', retryable: true })
    })

    it('自定义 PushSubscriptionError 保留错误码与默认文案', () => {
        const error = new PushSubscriptionError('vapid-invalid')
        expect(error.message).toBe(PUSH_SUBSCRIPTION_ERROR_MESSAGES['vapid-invalid'])
        expect(classifyPushSubscriptionError(error)).toEqual({
            code: 'vapid-invalid',
            message: PUSH_SUBSCRIPTION_ERROR_MESSAGES['vapid-invalid'],
            retryable: false,
        })
    })

    it('withPushTimeout 在超时与正常结束/原始拒绝时行为正确', async () => {
        await expect(withPushTimeout(Promise.resolve('ok'), 50)).resolves.toBe('ok')
        await expect(withPushTimeout(Promise.reject(new Error('boom')), 50)).rejects.toThrow('boom')
        const started = Date.now()
        const error = await withPushTimeout(new Promise<string>(() => undefined), 10).catch((caught: unknown) => caught)
        expect(error).toBeInstanceOf(PushSubscriptionError)
        expect((error as PushSubscriptionError).code).toBe('timeout')
        expect(Date.now() - started).toBeLessThan(200)
        const apiError = await withPushTimeout(new Promise<string>(() => undefined), 10, 'api-timeout').catch((caught: unknown) => caught)
        expect((apiError as PushSubscriptionError).code).toBe('api-timeout')
    })
})
