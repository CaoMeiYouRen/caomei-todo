import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated } from './hydration'

const NUXT_ASSET_DELAY_MS = 1200
const RAW_GOTO_OBSERVATION_MS = 400

/**
 * 延迟 Nuxt 客户端资源，制造 SSR DOM 已可见但 hydration 尚未完成的窗口。
 * 裸 goto 负例的观察窗必须小于资源延迟，确保点击确实落在 hydration 完成前。
 */
async function delayNuxtAssets(page: Page, delayMs = NUXT_ASSET_DELAY_MS): Promise<void> {
    await page.route('**/_nuxt/**', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, delayMs))
        await route.continue()
    })
}

test('gotoHydrated 在延迟资源下等待 hydration：裸 goto 点击详情失效、gotoHydrated 后打开详情', async ({ context, page }) => {
    test.setTimeout(120_000)
    const suffix = Date.now().toString(36)
    const list = await (await page.request.post('/api/lists', {
        data: { name: `hydration detail ${suffix}` },
    })).json() as { id: string }
    const task = await (await page.request.post(`/api/lists/${list.id}/tasks`, {
        data: { title: `hydration 详情任务 ${suffix}` },
    })).json() as { id: string }
    try {
        const rawPage = await context.newPage()
        await delayNuxtAssets(rawPage)
        await rawPage.goto(`/lists/${list.id}`, { waitUntil: 'commit' })
        await rawPage.locator('.task-item__main').filter({ hasText: `hydration 详情任务 ${suffix}` }).click()
        await rawPage.waitForTimeout(RAW_GOTO_OBSERVATION_MS)
        await expect(rawPage.locator('.task-detail'), '未等待 hydration 的裸 goto 不应打开详情').toHaveCount(0)
        await rawPage.close()

        const hydratedPage = await context.newPage()
        await delayNuxtAssets(hydratedPage)
        await gotoHydrated(hydratedPage, `/lists/${list.id}`)
        await hydratedPage.locator('.task-item__main').filter({ hasText: `hydration 详情任务 ${suffix}` }).click()
        await expect(hydratedPage.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        await hydratedPage.close()
    } finally {
        await page.request.delete(`/api/tasks/${task.id}`).catch(() => undefined)
        await page.request.delete(`/api/lists/${list.id}`).catch(() => undefined)
    }
})

test('gotoHydrated 在延迟资源下等待 hydration：裸 goto 快速添加失效、gotoHydrated 后成功', async ({ context, page }) => {
    test.setTimeout(120_000)
    const suffix = Date.now().toString(36)
    const list = await (await page.request.post('/api/lists', {
        data: { name: `hydration helper ${suffix}` },
    })).json() as { id: string }
    try {
        const rawPage = await context.newPage()
        await delayNuxtAssets(rawPage)
        await rawPage.goto(`/lists/${list.id}`, { waitUntil: 'commit' })
        const rawInput = rawPage.getByLabel('快捷添加任务标题')
        await rawInput.fill('未等待 hydration')
        await rawInput.press('Enter')
        await rawPage.waitForTimeout(RAW_GOTO_OBSERVATION_MS)
        const rawTasks = await (await page.request.get(`/api/lists/${list.id}/tasks`)).json() as unknown[]
        expect(rawTasks, '未等待 hydration 的裸 goto 不应提前创建任务').toHaveLength(0)
        await rawPage.close()

        const hydratedPage = await context.newPage()
        await delayNuxtAssets(hydratedPage)
        await gotoHydrated(hydratedPage, `/lists/${list.id}`)
        const hydrated = await hydratedPage.evaluate(() => {
            const nuxtWindow = window as unknown as { useNuxtApp?: () => { isHydrating?: boolean } }
            return nuxtWindow.useNuxtApp?.().isHydrating === false
        })
        expect(hydrated).toBe(true)
        const hydratedInput = hydratedPage.getByLabel('快捷添加任务标题')
        await hydratedInput.fill('已等待 hydration')
        await hydratedInput.press('Enter')
        await expect(hydratedPage.locator('.task-item').filter({ hasText: '已等待 hydration' })).toBeVisible()
    } finally {
        await page.request.delete(`/api/lists/${list.id}`).catch(() => undefined)
    }
})
