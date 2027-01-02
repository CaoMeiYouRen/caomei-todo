import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'sharing-test-password'
const screenshotDir = 'artifacts/ui/2026-12-10-a11y-zoom'

async function signUpAndSeed(page: Page): Promise<{ listId: string, taskId: string }> {
    const suffix = Date.now()
    const response = await page.request.post('/api/auth/sign-up/email', {
        data: { email: `a11y-${suffix}@zoom.test`, password: PASSWORD, name: 'a11y' },
    })
    expect(response.ok(), await response.text()).toBeTruthy()
    const list = await (await page.request.post('/api/lists', { data: { name: '无障碍验收' } })).json() as { id: string }
    const task = await (await page.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '焦点任务', notes: '备注' } })).json() as { id: string }
    return { listId: list.id, taskId: task.id }
}

async function pressF6(page: Page): Promise<{ prevented: boolean, tag: string }> {
    await page.evaluate(() => {
        const target = window as unknown as { __f6?: { prevented: boolean, tag: string } }
        target.__f6 = undefined
        window.addEventListener('keydown', (event) => {
            setTimeout(() => {
                target.__f6 = {
                    prevented: event.defaultPrevented,
                    tag: (document.activeElement as HTMLElement | null)?.tagName ?? '',
                }
            }, 0)
        }, { once: true })
    })
    await page.keyboard.press('F6')
    await page.waitForTimeout(100)
    return (await page.evaluate(() => (window as unknown as { __f6?: { prevented: boolean, tag: string } }).__f6)) ?? { prevented: false, tag: '' }
}

test('F6 在侧栏与主区循环，快捷键关闭后放行', async ({ page }) => {
    const { listId } = await signUpAndSeed(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/lists/${listId}`)
    await page.waitForLoadState('networkidle')

    const first = await pressF6(page)
    expect(first.prevented).toBe(true)
    const inSidebar = await page.evaluate(() => Boolean(document.querySelector('.app-sidebar')?.contains(document.activeElement)))
    expect(inSidebar).toBe(true)

    await page.keyboard.press('F6')
    const inMain = await page.evaluate(() => Boolean(document.querySelector('#main-content')?.contains(document.activeElement)))
    expect(inMain).toBe(true)

    // 720px（200% 等效）侧栏隐藏时回落到主区，不能变成死键。
    await page.setViewportSize({ width: 720, height: 800 })
    await page.goto(`/lists/${listId}`)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    const narrow = await pressF6(page)
    expect(narrow.prevented).toBe(true)
    const narrowInMain = await page.evaluate(() => Boolean(document.querySelector('#main-content')?.contains(document.activeElement)))
    expect(narrowInMain).toBe(true)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/lists/${listId}`)
    await page.waitForLoadState('networkidle')

    // 输入框聚焦时仍可切换，且不会输入字符。
    const input = page.getByLabel('快捷添加任务标题')
    await input.focus()
    await page.keyboard.press('F6')
    const stillInput = await page.evaluate(() => document.activeElement?.tagName === 'INPUT')
    expect(stillInput).toBe(false)
    expect(await input.inputValue()).toBe('')

    await page.goto('/settings')
    await page.waitForLoadState('networkidle')
    const toggle = page.getByRole('switch', { name: '启用键盘快捷键' })
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await Promise.all([
        page.waitForResponse((res) => res.url().includes('/api/settings/preferences') && res.request().method() === 'PUT'),
        toggle.click(),
    ])
    await expect(page.getByText('快捷键已关闭：F6 与其他快捷键不会拦截浏览器按键，可随时重新开启。')).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    const off = await pressF6(page)
    expect(off.prevented).toBe(false)
    expect(off.tag).toBe('BODY')
})

test('200% 等效宽度下关键页面无横向滚动', async ({ page }) => {
    mkdirSync(screenshotDir, { recursive: true })
    const { listId, taskId } = await signUpAndSeed(page)
    const routes = ['/', `/lists/${listId}`, `/tasks/${taskId}`, '/settings', '/calendar', '/ai/review']
    for (const width of [320, 512, 720, 960]) {
        await page.setViewportSize({ width, height: 800 })
        for (const route of routes) {
            await page.goto(route)
            await page.waitForLoadState('networkidle')
            const metrics = await page.evaluate(() => {
                const main = document.querySelector('#main-content')
                const controls = [...document.querySelectorAll<HTMLElement>('#main-content button, #main-content a[href], #main-content input, #main-content select')]
                    .filter((element) => element.offsetParent !== null)
                const outOfView = controls.filter((element) => {
                    const rect = element.getBoundingClientRect()
                    return rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1)
                }).length
                return {
                    overflow: document.documentElement.scrollWidth - window.innerWidth,
                    mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
                    outOfView,
                }
            })
            expect(metrics.overflow, `${route} @ ${width}`).toBeLessThanOrEqual(1)
            expect(metrics.mainOverflow, `${route} @ ${width}`).toBeLessThanOrEqual(1)
            expect(metrics.outOfView, `${route} @ ${width}`).toBe(0)
            if (width === 720 || width === 320) {
                const name = route === '/' ? 'home' : route.replaceAll('/', '_').replace(/^_/, '')
                await page.screenshot({ path: `${screenshotDir}/${name}-${width}.png`, fullPage: false })
            }
        }
    }
})
