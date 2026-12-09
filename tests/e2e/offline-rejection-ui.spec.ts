import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const screenshotDir = 'artifacts/ui-check/offline'

async function writeRejections(page: Page, rejections: Array<Record<string, unknown>>): Promise<void> {
    await page.evaluate(async (value) => {
        await new Promise<void>((resolve, reject) => {
            const open = indexedDB.open('caomei-todo')
            open.onerror = () => reject(open.error)
            open.onsuccess = () => {
                const db = open.result
                const tx = db.transaction('meta', 'readwrite')
                tx.objectStore('meta').put({ key: 'rejections', value })
                tx.oncomplete = () => resolve()
                tx.onerror = () => reject(tx.error)
            }
        })
    }, rejections)
}

function rejection(overrides: Record<string, unknown>): Record<string, unknown> {
    return {
        opId: `ui-${Date.now()}-${Math.random()}`,
        taskId: 'task',
        listId: 'missing-list',
        code: 'not_found',
        message: '列表已不可访问',
        at: new Date().toISOString(),
        ...overrides,
    }
}

test('离线拒绝横幅：仅列表访问失效显示返回入口，320/390 不溢出', async ({ page }) => {
    mkdirSync(screenshotDir, { recursive: true })
    await page.goto('/lists')
    await page.waitForLoadState('networkidle')

    // 参数错误等其他原因不显示返回入口。
    await writeRejections(page, [rejection({ code: 'invalid', listId: 'missing-list' })])
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/服务器拒绝/)).toBeVisible()
    await expect(page.getByRole('button', { name: /返回列表|Back to lists/ })).toHaveCount(0)

    // 列表访问失效且本地已不可见时显示返回入口。
    await writeRejections(page, [rejection({ code: 'not_found', listId: 'missing-list' })])
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: '返回列表' })).toBeVisible()

    for (const locale of ['zh-CN', 'en-US']) {
        await page.context().addCookies([{ name: 'caomei-todo-locale', value: locale, domain: '127.0.0.1', path: '/' }])
        for (const theme of ['light', 'dark']) {
            for (const [width, height] of [[320, 700], [390, 844]] as const) {
                await page.setViewportSize({ width, height })
                await page.evaluate((value) => localStorage.setItem('caomei-todo-theme', value), theme)
                await page.reload()
                await page.waitForLoadState('networkidle')
                await page.waitForTimeout(300)
                const metrics = await page.evaluate(() => {
                    const banner = document.querySelector('.offline-banner')
                    const tabbar = document.querySelector('.app-tabbar')
                    const bannerRect = banner?.getBoundingClientRect()
                    const tabbarRect = tabbar?.getBoundingClientRect()
                    return {
                        overflow: document.documentElement.scrollWidth - window.innerWidth,
                        overlapTabbar: Boolean(bannerRect && tabbarRect && bannerRect.bottom > tabbarRect.top + 1),
                        inViewport: Boolean(bannerRect && bannerRect.left >= -1 && bannerRect.right <= window.innerWidth + 1),
                    }
                })
                expect(metrics.overflow).toBeLessThanOrEqual(1)
                expect(metrics.overlapTabbar).toBe(false)
                expect(metrics.inViewport).toBe(true)
                await page.screenshot({ path: `${screenshotDir}/banner-${locale}-${width}-${theme}.png` })
            }
        }
    }

    await page.getByRole('button', { name: /返回列表|Back to lists/ }).click()
    await expect(page.getByRole('button', { name: /返回列表|Back to lists/ })).toHaveCount(0)
    await page.evaluate(async () => {
        await new Promise<void>((resolve) => {
            const open = indexedDB.open('caomei-todo')
            open.onsuccess = () => {
                const db = open.result
                const tx = db.transaction('meta', 'readwrite')
                tx.objectStore('meta').put({ key: 'rejections', value: [] })
                tx.oncomplete = () => resolve()
            }
        })
    })
})
