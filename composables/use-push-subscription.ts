interface PushSubscriptionState {
    supported: boolean
    permission: NotificationPermission | 'unsupported'
    subscribed: boolean
    busy: boolean
    error: string
}

function initialState(): PushSubscriptionState {
    return {
        supported: false,
        permission: 'unsupported',
        subscribed: false,
        busy: false,
        error: '',
    }
}

function toApplicationServerKey(value: string): ArrayBuffer {
    const padding = '='.repeat((4 - value.length % 4) % 4)
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
    const raw = atob(base64)
    const buffer = new ArrayBuffer(raw.length)
    const bytes = new Uint8Array(buffer)
    for (let index = 0; index < raw.length; index += 1) {
        bytes[index] = raw.charCodeAt(index)
    }
    return buffer
}

/**
 * 推送使用独立 scope 的 Service Worker，避免替换 Workbox 生成的离线 SW。
 */
async function getPushRegistration(): Promise<ServiceWorkerRegistration> {
    const existing = await navigator.serviceWorker.getRegistration('/push/')
    if (existing?.active) {
        return existing
    }
    const registration = await navigator.serviceWorker.register('/push-worker.js', { scope: '/push/' })
    if (registration.active) {
        return registration
    }
    await new Promise<void>((resolve) => {
        const worker = registration.installing ?? registration.waiting
        if (!worker) {
            resolve()
            return
        }
        const timer = setTimeout(resolve, 3000)
        worker.addEventListener('statechange', () => {
            if (worker.state === 'activated') {
                clearTimeout(timer)
                resolve()
            }
        })
    })
    return registration
}

function isSupported(): boolean {
    return import.meta.client
        && 'serviceWorker' in navigator
        && 'PushManager' in window
        && 'Notification' in window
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
            const registration = await navigator.serviceWorker.getRegistration('/push/')
            state.value.subscribed = Boolean(registration && await registration.pushManager.getSubscription())
        } catch {
            state.value.subscribed = false
        }
    }

    async function subscribe(): Promise<void> {
        state.value.error = ''
        state.value.busy = true
        try {
            if (!isSupported()) {
                throw new Error('当前浏览器不支持 Web Push')
            }
            if (Notification.permission === 'denied') {
                throw new Error('通知权限已被拒绝，请在浏览器设置中恢复')
            }
            if (Notification.permission !== 'granted') {
                const permission = await Notification.requestPermission()
                if (permission !== 'granted') {
                    throw new Error('未获得通知权限')
                }
            }
            const { publicKey } = await $fetch<{ publicKey: string }>('/api/push/public-key')
            const registration = await getPushRegistration()
            const existing = await registration.pushManager.getSubscription()
            const subscription = existing ?? await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: toApplicationServerKey(publicKey),
            })
            const json = subscription.toJSON()
            if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
                throw new Error('浏览器返回的订阅信息不完整')
            }
            await $fetch('/api/push/subscriptions', {
                method: 'POST',
                body: {
                    endpoint: json.endpoint,
                    keys: {
                        p256dh: json.keys.p256dh,
                        auth: json.keys.auth,
                    },
                    userAgent: navigator.userAgent,
                },
            })
            state.value.permission = Notification.permission
            state.value.subscribed = true
        } catch (error) {
            state.value.error = error instanceof Error ? error.message : '订阅失败'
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
            const registration = await navigator.serviceWorker.getRegistration('/push/')
            const subscription = await registration?.pushManager.getSubscription()
            if (subscription) {
                await $fetch('/api/push/subscriptions', {
                    method: 'DELETE',
                    body: { endpoint: subscription.endpoint },
                })
                await subscription.unsubscribe()
            }
            state.value.subscribed = false
        } catch (error) {
            state.value.error = error instanceof Error ? error.message : '关闭通知失败'
        } finally {
            state.value.busy = false
        }
    }

    return { state, refresh, subscribe, unsubscribe }
}
