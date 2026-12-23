export type PushSubscriptionErrorCode =
    | 'unsupported'
    | 'permission-denied'
    | 'permission-dismissed'
    | 'insecure-context'
    | 'service-worker'
    | 'service-worker-timeout'
    | 'vapid-invalid'
    | 'vapid-missing'
    | 'push-service-unavailable'
    | 'network'
    | 'timeout'
    | 'api-timeout'
    | 'auth-required'
    | 'server'
    | 'subscription-incomplete'
    | 'unknown'

export interface PushSubscriptionErrorInfo {
    code: PushSubscriptionErrorCode
    message: string
    retryable: boolean
}

export const PUSH_SUBSCRIPTION_ERROR_MESSAGES: Record<PushSubscriptionErrorCode, string> = {
    unsupported: '当前浏览器不支持 Web Push，可改用下方外部通道（如邮件、Webhook）接收提醒。',
    'permission-denied': '通知权限已被拒绝，请在浏览器站点设置中允许通知后刷新页面重试。',
    'permission-dismissed': '未获得通知权限，请允许通知后重试；也可改用下方外部通道接收提醒。',
    'insecure-context': '当前页面不是 HTTPS 安全上下文，无法启用 Web Push；请通过 HTTPS 访问后重试。',
    'service-worker': '推送 Service Worker 未就绪或注册失败，请刷新页面后重试。',
    'service-worker-timeout': '推送 Service Worker 启动超时，请刷新页面后重试。',
    'vapid-invalid': '服务端 VAPID 公钥无效或格式错误（需为 65 字节 base64url 公钥），请联系管理员检查 VAPID_PUBLIC_KEY，或先使用下方外部通道。',
    'vapid-missing': '服务端未配置 Web Push（VAPID 密钥缺失或无效），请联系管理员配置 VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT，或先使用下方外部通道。',
    'push-service-unavailable': '浏览器推送服务不可用（push service error）：当前网络可能无法访问浏览器推送服务（Android Chrome 依赖系统 Web Push / Google Play 服务）。请检查网络或改用 Chrome 后重试；仍不可用时请使用下方外部通道（如邮件、Webhook）作为兜底。',
    network: '网络连接失败，无法连接浏览器推送服务或服务器，请检查网络后重试。',
    timeout: '浏览器推送服务响应超时，请检查网络后重试；仍失败时请使用下方外部通道。',
    'api-timeout': '请求服务端超时，请检查网络后重试（当前未启用通知）。',
    'auth-required': '登录状态已失效，请重新登录后再启用通知。',
    server: '保存推送订阅失败，服务端暂时不可用，请稍后重试（当前未启用通知）。',
    'subscription-incomplete': '浏览器返回的推送订阅信息不完整，请重试或更换浏览器。',
    unknown: '启用通知失败，请稍后重试；如持续失败，请在下方配置外部通道作为兜底。',
}

export class PushSubscriptionError extends Error {
    readonly code: PushSubscriptionErrorCode

    constructor(code: PushSubscriptionErrorCode, message?: string) {
        super(message ?? PUSH_SUBSCRIPTION_ERROR_MESSAGES[code])
        this.name = 'PushSubscriptionError'
        this.code = code
    }
}

export function isPushSubscriptionError(error: unknown): error is PushSubscriptionError {
    return error instanceof PushSubscriptionError
        || (error instanceof Error && error.name === 'PushSubscriptionError' && typeof (error as { code?: unknown }).code === 'string')
}

function readErrorName(error: unknown): string {
    if (error && typeof error === 'object' && 'name' in error && typeof error.name === 'string') {
        return error.name
    }
    return ''
}

function readErrorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message
    }
    if (typeof error === 'string') {
        return error
    }
    if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
        return error.message
    }
    return ''
}

function readStatusCode(error: unknown): number | undefined {
    if (!error || typeof error !== 'object') {
        return undefined
    }
    const candidate = error as { statusCode?: unknown, status?: unknown, response?: { status?: unknown }, data?: { statusCode?: unknown } }
    for (const value of [candidate.statusCode, candidate.status, candidate.response?.status, candidate.data?.statusCode]) {
        if (typeof value === 'number' && Number.isFinite(value)) {
            return value
        }
    }
    return undefined
}

function info(code: PushSubscriptionErrorCode, retryable: boolean): PushSubscriptionErrorInfo {
    return { code, message: PUSH_SUBSCRIPTION_ERROR_MESSAGES[code], retryable }
}

/**
 * 将浏览器 Push API / Service Worker / 服务端错误归类为可操作的中文提示。
 * 不返回原始 device endpoint、token 或浏览器内部堆栈。
 */
export function classifyPushSubscriptionError(error: unknown): PushSubscriptionErrorInfo {
    if (isPushSubscriptionError(error)) {
        const code = error.code
        const retryable = !['unsupported', 'permission-denied', 'insecure-context', 'vapid-invalid', 'vapid-missing', 'auth-required'].includes(code)
        return info(code, retryable)
    }
    const name = readErrorName(error)
    const message = readErrorMessage(error)
    const status = readStatusCode(error)

    if (status === 401 || status === 403) {
        return info('auth-required', false)
    }
    if (status === 503 && /vapid|web push|未配置/i.test(message)) {
        return info('vapid-missing', false)
    }
    if (status !== undefined && status >= 500) {
        return info('server', true)
    }
    if (/push service error|could not connect to push service|failed to connect to push service/i.test(message)) {
        return info('push-service-unavailable', true)
    }
    if (/no active service worker/i.test(message)) {
        return info('service-worker', true)
    }
    if (/permission denied|notallowed/i.test(`${name} ${message}`)) {
        return info('permission-denied', false)
    }
    if (/application server key|applicationserverkey|vapid public key/i.test(message)) {
        return info('vapid-invalid', false)
    }
    if (/vapid|web push 未配置/i.test(message)) {
        return info('vapid-missing', false)
    }
    if (name === 'SecurityError' || /secure context|only secure origins|insecure/i.test(message)) {
        return info('insecure-context', false)
    }
    if (name === 'InvalidAccessError') {
        return info('vapid-invalid', false)
    }
    if (name === 'NotSupportedError' || /not supported|unsupported/i.test(message)) {
        return info('unsupported', false)
    }
    if (name === 'NotAllowedError') {
        return info('permission-denied', false)
    }
    if (name === 'TimeoutError' || /timed? ?out|timeout/i.test(message)) {
        return info('timeout', true)
    }
    if (name === 'AbortError') {
        return info('push-service-unavailable', true)
    }
    if (name === 'NetworkError' || /failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
        return info('network', true)
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return info('network', true)
    }
    return info('unknown', true)
}

/**
 * 给浏览器 Push API / 网络请求增加单次超时，避免按钮长时间处于 loading。
 */
export function withPushTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    code: PushSubscriptionErrorCode = 'timeout',
): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        let settled = false
        const timer = setTimeout(() => {
            if (settled) {
                return
            }
            settled = true
            reject(new PushSubscriptionError(code))
        }, timeoutMs)
        promise.then(
            (value) => {
                if (settled) {
                    return
                }
                settled = true
                clearTimeout(timer)
                resolve(value)
            },
            (error: unknown) => {
                if (settled) {
                    return
                }
                settled = true
                clearTimeout(timer)
                reject(error)
            },
        )
    })
}
