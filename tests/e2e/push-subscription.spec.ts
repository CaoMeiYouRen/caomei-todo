import { expect, test } from '@playwright/test'
import { waitForHydration } from './hydration'

interface PushTestState {
    registerCalls: Array<{ url: string, scope: string | null }>
    subscribeScopes: string[]
    staleUnsubscribed: boolean
}

test('订阅绑定独立 /push/ worker 并清理根 scope 旧订阅', async ({ context, page, browserName }) => {
    test.skip(browserName !== 'chromium', '依赖 Chromium 通知权限与 Service Worker 模拟')
    await context.grantPermissions(['notifications'], { origin: 'http://127.0.0.1:3000' })

    const freshEndpoint = `https://push.example.test/push-worker-${Date.now()}`
    const staleEndpoint = `https://push.example.test/root-legacy-${Date.now()}`

    await page.addInitScript(({ freshEndpoint: fresh, staleEndpoint: stale }) => {
        const state: PushTestState = {
            registerCalls: [],
            subscribeScopes: [],
            staleUnsubscribed: false,
        }
        ;(window as unknown as { __pushTest: PushTestState }).__pushTest = state

        // Headless Chromium 无系统通知服务，Notification.permission 会报 denied；订阅逻辑测试只验证绑定与清理。
        Object.defineProperty(Notification, 'permission', {
            configurable: true,
            get: () => 'granted',
        })

        const originalRegister = ServiceWorkerContainer.prototype.register
        ServiceWorkerContainer.prototype.register = function (url, options) {
            state.registerCalls.push({ url: String(url), scope: options?.scope ?? null })
            return originalRegister.call(this, url, options)
        }

        function makeSubscription(endpoint: string, onUnsubscribe?: () => void) {
            return {
                endpoint,
                options: {},
                toJSON: () => ({ endpoint, keys: { p256dh: 'e2e-p256dh', auth: 'e2e-auth' } }),
                unsubscribe: async () => {
                    onUnsubscribe?.()
                    return true
                },
            }
        }

        Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
            configurable: true,
            get() {
                const scopePath = new URL(this.scope).pathname
                const subscription = scopePath === '/push/'
                    ? null
                    : makeSubscription(stale, () => {
                        state.staleUnsubscribed = true
                    })
                return {
                    getSubscription: async () => subscription,
                    subscribe: async () => {
                        state.subscribeScopes.push(scopePath)
                        return makeSubscription(fresh)
                    },
                }
            },
        })
    }, { freshEndpoint, staleEndpoint })

    await page.route('**/api/push/public-key', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ publicKey: 'AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA' }),
    }))

    await page.goto('/settings')
    await waitForHydration(page)
    // 等主 PWA 根 scope Service Worker 就绪，复现 getRegistration('/push/') 前缀匹配场景
    await page.evaluate(async () => {
        await navigator.serviceWorker.ready
    })

    const notifyBlock = page.getByRole('region', { name: '浏览器推送' })
    await expect(notifyBlock.getByRole('button', { name: '启用通知' })).toBeVisible()
    await expect(notifyBlock.getByRole('button', { name: '重新订阅' })).toHaveCount(0)

    const postPromise = page.waitForResponse((response) => response.url().endsWith('/api/push/subscriptions') && response.request().method() === 'POST')
    const deletePromise = page.waitForResponse((response) => response.url().endsWith('/api/push/subscriptions') && response.request().method() === 'DELETE')
    await notifyBlock.getByRole('button', { name: '启用通知' }).click()
    const [postResponse, deleteResponse] = await Promise.all([postPromise, deletePromise])

    expect(postResponse.status()).toBe(201)
    expect(postResponse.request().postDataJSON()).toMatchObject({
        endpoint: freshEndpoint,
        keys: { p256dh: 'e2e-p256dh', auth: 'e2e-auth' },
    })
    expect((deleteResponse.request().postDataJSON() as { endpoint: string }).endpoint).toBe(staleEndpoint)
    await expect(notifyBlock.getByRole('button', { name: '重新订阅' })).toBeVisible()

    const state = await page.evaluate(() => (window as unknown as { __pushTest: PushTestState }).__pushTest)
    expect(state.registerCalls).toContainEqual({ url: '/push-worker.js', scope: '/push/' })
    expect(state.subscribeScopes).toEqual(['/push/'])
    expect(state.staleUnsubscribed).toBe(true)

    // 清理服务端新订阅记录，避免影响其他用例
    await page.request.delete('/api/push/subscriptions', { data: { endpoint: freshEndpoint } })
})
