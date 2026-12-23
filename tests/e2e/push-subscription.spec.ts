import { expect, test } from '@playwright/test'
import { waitForHydration } from './hydration'

const VALID_VAPID_PUBLIC_KEY = 'BAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0-P0A'

interface PushTestState {
    registerCalls: Array<{ url: string, scope: string | null }>
    subscribeScopes: string[]
    staleUnsubscribed: boolean
}

interface PushRetryTestState {
    subscribeCalls: number
    subscribed: boolean
}

test('旧根 scope 订阅自动迁移到独立 /push/ worker', async ({ context, page, browserName }) => {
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
        body: JSON.stringify({ publicKey: VALID_VAPID_PUBLIC_KEY }),
    }))

    // 先加载首页让主 PWA 根 scope worker 激活，复现旧订阅所在环境
    await page.goto('/')
    await waitForHydration(page)
    await page.evaluate(async () => {
        await navigator.serviceWorker.ready
    })

    const notifyBlock = page.getByRole('region', { name: '浏览器推送' })
    const postPromise = page.waitForResponse((response) => response.url().endsWith('/api/push/subscriptions') && response.request().method() === 'POST')
    const deletePromise = page.waitForResponse((response) => response.url().endsWith('/api/push/subscriptions') && response.request().method() === 'DELETE')
    await page.goto('/settings')
    await waitForHydration(page)
    const [postResponse, deleteResponse] = await Promise.all([postPromise, deletePromise])

    expect(postResponse.status()).toBe(201)
    expect(postResponse.request().postDataJSON()).toMatchObject({
        endpoint: freshEndpoint,
        keys: { p256dh: 'e2e-p256dh', auth: 'e2e-auth' },
    })
    expect((deleteResponse.request().postDataJSON() as { endpoint: string }).endpoint).toBe(staleEndpoint)
    await expect(notifyBlock.getByRole('button', { name: '重新订阅' })).toBeVisible()
    await expect(notifyBlock.getByRole('button', { name: '启用通知' })).toHaveCount(0)

    const state = await page.evaluate(() => (window as unknown as { __pushTest: PushTestState }).__pushTest)
    expect(state.registerCalls).toContainEqual({ url: '/push-worker.js', scope: '/push/' })
    expect(state.subscribeScopes).toEqual(['/push/'])
    expect(state.staleUnsubscribed).toBe(true)

    // 清理服务端新订阅记录，避免影响其他用例
    await page.request.delete('/api/push/subscriptions', { data: { endpoint: freshEndpoint } })
})

test('浏览器推送服务报错时显示可操作中文提示并可重试成功', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '依赖 Chromium 通知权限与 Service Worker 模拟')
    const freshEndpoint = `https://push.example.test/push-retry-${Date.now()}`

    await page.addInitScript(({ endpoint }) => {
        const state: PushRetryTestState = { subscribeCalls: 0, subscribed: false }
        ;(window as unknown as { __pushRetryTest: PushRetryTestState }).__pushRetryTest = state
        Object.defineProperty(Notification, 'permission', {
            configurable: true,
            get: () => 'granted',
        })
        function makeSubscription() {
            return {
                endpoint,
                options: {},
                toJSON: () => ({ endpoint, keys: { p256dh: 'e2e-p256dh', auth: 'e2e-auth' } }),
                unsubscribe: async () => true,
            }
        }
        Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
            configurable: true,
            get() {
                const scopePath = new URL(this.scope).pathname
                return {
                    getSubscription: async () => null,
                    subscribe: async () => {
                        if (scopePath !== '/push/') {
                            return null
                        }
                        state.subscribeCalls += 1
                        if (state.subscribeCalls === 1) {
                            throw new DOMException('Registration failed - push service error', 'AbortError')
                        }
                        state.subscribed = true
                        return makeSubscription()
                    },
                }
            },
        })
    }, { endpoint: freshEndpoint })

    await page.route('**/api/push/public-key', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ publicKey: VALID_VAPID_PUBLIC_KEY }),
    }))

    await page.goto('/settings')
    await waitForHydration(page)
    const notifyBlock = page.getByRole('region', { name: '浏览器推送' })
    const enableButton = notifyBlock.getByRole('button', { name: '启用通知' })

    await enableButton.click()
    const alert = notifyBlock.getByRole('alert')
    await expect(alert).toBeVisible()
    await expect(alert).toContainText('浏览器推送服务不可用')
    await expect(alert).toContainText('外部通道')
    await expect(alert).not.toHaveText('Registration failed - push service error')
    await expect(enableButton).toBeVisible()

    await enableButton.click()
    await expect(notifyBlock.getByRole('button', { name: '关闭通知' })).toBeVisible()
    await expect(notifyBlock.getByRole('alert')).toHaveCount(0)
    const state = await page.evaluate(() => (window as unknown as { __pushRetryTest: PushRetryTestState }).__pushRetryTest)
    expect(state).toMatchObject({ subscribeCalls: 2, subscribed: true })

    await page.request.delete('/api/push/subscriptions', { data: { endpoint: freshEndpoint } })
})

test('VAPID 公钥格式错误时提示配置问题而不是裸浏览器错误', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '依赖 Chromium 通知权限与 Service Worker 模拟')
    await page.addInitScript(() => {
        Object.defineProperty(Notification, 'permission', {
            configurable: true,
            get: () => 'granted',
        })
    })
    await page.route('**/api/push/public-key', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ publicKey: 'not-a-valid-vapid-key' }),
    }))

    await page.goto('/settings')
    await waitForHydration(page)
    const notifyBlock = page.getByRole('region', { name: '浏览器推送' })
    await notifyBlock.getByRole('button', { name: '启用通知' }).click()
    const alert = notifyBlock.getByRole('alert')
    await expect(alert).toBeVisible()
    await expect(alert).toContainText('VAPID 公钥无效或格式错误')
    await expect(alert).toContainText('VAPID_PUBLIC_KEY')
    await expect(alert).not.toHaveText(/InvalidAccessError|Invalid character/)
})
