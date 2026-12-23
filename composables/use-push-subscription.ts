import { classifyPushSubscriptionError, PushSubscriptionError, withPushTimeout } from '~~/shared/push/errors'
import { isPushRegistration, PUSH_SCOPE, PUSH_WORKER_PATH } from '~~/shared/push/registration'
import { toApplicationServerKey } from '~~/shared/push/vapid'

interface PushSubscriptionState {
    supported: boolean
    permission: NotificationPermission | 'unsupported'
    subscribed: boolean
    busy: boolean
    error: string
}

const ROOT_SCOPE = '/'
const SW_ACTIVATION_TIMEOUT_MS = 10_000
const PUSH_SUBSCRIBE_TIMEOUT_MS = 25_000
const PUSH_API_TIMEOUT_MS = 15_000

function initialState(): PushSubscriptionState {
    return {
        supported: false,
        permission: 'unsupported',
        subscribed: false,
        busy: false,
        error: '',
    }
}

/**
 * 等待新注册的推送 worker 激活，避免向未就绪的 registration 发起 subscribe。
 */
async function waitForActivation(registration: ServiceWorkerRegistration): Promise<void> {
    if (registration.active) {
        return
    }
    const worker = registration.installing ?? registration.waiting
    if (!worker) {
        throw new PushSubscriptionError('service-worker')
    }
    const targetWorker = worker
    await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
            targetWorker.removeEventListener('statechange', handleStateChange)
            reject(new PushSubscriptionError('service-worker-timeout'))
        }, SW_ACTIVATION_TIMEOUT_MS)
        function handleStateChange(): void {
            if (targetWorker.state === 'activated') {
                clearTimeout(timer)
                targetWorker.removeEventListener('statechange', handleStateChange)
                resolve()
            } else if (targetWorker.state === 'redundant') {
                clearTimeout(timer)
                targetWorker.removeEventListener('statechange', handleStateChange)
                reject(new PushSubscriptionError('service-worker'))
            }
        }
        targetWorker.addEventListener('statechange', handleStateChange)
        if (targetWorker.state === 'activated' || targetWorker.state === 'redundant') {
            handleStateChange()
        }
    })
}

/**
 * 推送使用独立 scope 的 Service Worker，避免替换 Workbox 生成的离线 SW。
 *
 * 注意：getRegistration('/push/') 在主 worker 存在时会因前缀匹配返回根 scope，
 * 必须校验 scope，否则订阅会绑定到没有 push 监听的离线 worker。
 */
async function getPushRegistration(): Promise<ServiceWorkerRegistration> {
    const existing = await navigator.serviceWorker.getRegistration(PUSH_SCOPE)
    if (isPushRegistration(existing) && existing.active) {
        return existing
    }
    let registration: ServiceWorkerRegistration
    try {
        registration = await navigator.serviceWorker.register(PUSH_WORKER_PATH, { scope: PUSH_SCOPE })
    } catch (error) {
        if (error instanceof Error && error.name === 'SecurityError') {
            throw new PushSubscriptionError('insecure-context')
        }
        throw new PushSubscriptionError('service-worker')
    }
    await waitForActivation(registration)
    return registration
}

async function getRootRegistration(): Promise<ServiceWorkerRegistration | null> {
    const registration = await navigator.serviceWorker.getRegistration(ROOT_SCOPE)
    return registration && !isPushRegistration(registration) ? registration : null
}

async function removeRegistrationSubscription(
    registration: ServiceWorkerRegistration,
    options: { strict: boolean },
): Promise<boolean> {
    const subscription = await registration.pushManager.getSubscription()
    if (!subscription) {
        return false
    }
    const endpoint = subscription.toJSON().endpoint
    if (endpoint) {
        try {
            await $fetch('/api/push/subscriptions', {
                method: 'DELETE',
                body: { endpoint },
            })
        } catch (error) {
            if (options.strict) {
                throw error
            }
        }
    }
    await subscription.unsubscribe()
    return true
}

/**
 * 清理早期版本误绑定到根 Workbox worker 的旧订阅，避免服务端继续向无监听 worker 投递。
 */
async function cleanupLegacyRootSubscription(currentEndpoint: string): Promise<void> {
    const root = await getRootRegistration()
    if (!root) {
        return
    }
    try {
        const subscription = await root.pushManager.getSubscription()
        if (!subscription) {
            return
        }
        if (subscription.toJSON().endpoint === currentEndpoint) {
            return
        }
        await removeRegistrationSubscription(root, { strict: false })
    } catch {
        // 旧订阅清理失败不阻塞新的推送订阅。
    }
}

function isSupported(): boolean {
    return import.meta.client
        && window.isSecureContext !== false
        && 'serviceWorker' in navigator
        && 'PushManager' in window
        && 'Notification' in window
}

function isSecureContext(): boolean {
    return typeof window === 'undefined' || window.isSecureContext !== false
}

/**
 * Web Push 订阅：只调用公开 API，不在客户端保存 VAPID 私钥。
 */
export function usePushSubscription() {
    const state = useState<PushSubscriptionState>('push-subscription', initialState)

    async function refresh(): Promise<void> {
        if (!import.meta.client) {
            return
        }
        state.value.supported = isSupported()
        if (!state.value.supported) {
            state.value.permission = 'unsupported'
            state.value.subscribed = false
            return
        }
        state.value.permission = Notification.permission
        // 未授权时无需探测 Push 订阅，避免部分浏览器在无权限时阻塞 Service Worker 查询。
        if (Notification.permission !== 'granted') {
            state.value.subscribed = false
            return
        }
        try {
            const registration = await navigator.serviceWorker.getRegistration(PUSH_SCOPE)
            const pushRegistration = isPushRegistration(registration) ? registration : null
            state.value.subscribed = Boolean(pushRegistration && await pushRegistration.pushManager.getSubscription())
        } catch {
            state.value.subscribed = false
        }
    }

    async function registerSubscription(): Promise<void> {
        if (!isSecureContext()) {
            throw new PushSubscriptionError('insecure-context')
        }
        if (!isSupported()) {
            throw new PushSubscriptionError('unsupported')
        }
        if (Notification.permission === 'denied') {
            throw new PushSubscriptionError('permission-denied')
        }
        if (Notification.permission !== 'granted') {
            const permission = await Notification.requestPermission()
            if (permission !== 'granted') {
                throw new PushSubscriptionError(permission === 'denied' ? 'permission-denied' : 'permission-dismissed')
            }
        }
        const keyResponse = await withPushTimeout(
            $fetch<{ publicKey: string }>('/api/push/public-key'),
            PUSH_API_TIMEOUT_MS,
            'api-timeout',
        )
        if (typeof keyResponse?.publicKey !== 'string' || !keyResponse.publicKey.trim()) {
            throw new PushSubscriptionError('vapid-missing')
        }
        const applicationServerKey = toApplicationServerKey(keyResponse.publicKey)
        const registration = await getPushRegistration()
        const existing = await withPushTimeout(registration.pushManager.getSubscription(), PUSH_API_TIMEOUT_MS)
        const subscription = existing ?? await withPushTimeout(
            registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey,
            }),
            PUSH_SUBSCRIBE_TIMEOUT_MS,
        )
        const json = subscription.toJSON()
        if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
            throw new PushSubscriptionError('subscription-incomplete')
        }
        await withPushTimeout($fetch('/api/push/subscriptions', {
            method: 'POST',
            body: {
                endpoint: json.endpoint,
                keys: {
                    p256dh: json.keys.p256dh,
                    auth: json.keys.auth,
                },
                userAgent: navigator.userAgent,
            },
        }), PUSH_API_TIMEOUT_MS, 'api-timeout')
        await cleanupLegacyRootSubscription(json.endpoint)
        state.value.permission = Notification.permission
        state.value.subscribed = true
    }

    async function subscribe(): Promise<void> {
        state.value.error = ''
        state.value.busy = true
        try {
            await registerSubscription()
        } catch (error) {
            state.value.error = classifyPushSubscriptionError(error).message
        } finally {
            state.value.busy = false
        }
    }

    /**
     * 旧版本把订阅绑到了根 scope 的离线 worker；授权仍有效时自动迁移到独立推送 worker。
     */
    async function migrateLegacySubscription(): Promise<boolean> {
        if (!isSupported() || Notification.permission !== 'granted' || state.value.busy || state.value.subscribed) {
            return false
        }
        try {
            const root = await getRootRegistration()
            if (!root) {
                return false
            }
            if (!await root.pushManager.getSubscription()) {
                return false
            }
            state.value.busy = true
            state.value.error = ''
            await registerSubscription()
            return true
        } catch {
            return false
        } finally {
            state.value.busy = false
        }
    }

    async function unsubscribe(): Promise<void> {
        state.value.error = ''
        state.value.busy = true
        try {
            if (!isSupported()) {
                return
            }
            const registrations: ServiceWorkerRegistration[] = []
            const pushRegistration = await navigator.serviceWorker.getRegistration(PUSH_SCOPE)
            if (isPushRegistration(pushRegistration)) {
                registrations.push(pushRegistration)
            }
            const rootRegistration = await getRootRegistration()
            if (rootRegistration) {
                registrations.push(rootRegistration)
            }
            for (const registration of registrations) {
                await removeRegistrationSubscription(registration, { strict: true })
            }
            state.value.subscribed = false
        } catch (error) {
            state.value.error = classifyPushSubscriptionError(error).message
        } finally {
            state.value.busy = false
        }
    }

    return { state, refresh, subscribe, unsubscribe, migrateLegacySubscription }
}
