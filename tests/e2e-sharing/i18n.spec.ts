import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'


test('英文核心路径无中文残留，且可切回中文', async ({ browser }) => {
    const context = await browser.newContext()
    await context.addCookies([{ name: 'caomei-todo-locale', value: 'en-US', domain: '127.0.0.1', path: '/' }])
    const request = context.request
    const signup = await request.post('/api/auth/sign-up/email', {
        headers: { origin: 'http://127.0.0.1:3000' },
        data: { email: `i18n-${Date.now()}@x.test`, password: 'i18n-test-password', name: 'i18n' },
    })
    expect(signup.ok()).toBeTruthy()
    const list = await (await request.post('/api/lists', { data: { name: 'I18n list' } })).json() as { id: string }
    const task = await (await request.post(`/api/lists/${list.id}/tasks`, { data: { title: 'I18n task', dueAt: new Date().toISOString(), dueTz: 'UTC' } })).json() as { id: string }

    const page = await context.newPage()
    for (const route of ['/', '/lists', `/lists/${list.id}`, `/tasks/${task.id}`, '/search', '/settings', '/trash', '/calendar', '/ai/review', '/styleguide']) {
        await page.goto(route)
        await page.waitForTimeout(800)
        const han = await page.evaluate(() => {
            const pattern = /[\u4e00-\u9fff\u3001\u3002\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f\u300a\u300b\u300c\u300d\u300e\u300f\u201c\u201d]/
            const allowed = new Set(['简体中文'])
            const values: string[] = []
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
            while (walker.nextNode()) {
                const text = walker.currentNode.textContent?.trim() ?? ''
                if (text && !text.startsWith('window.__NUXT__') && pattern.test(text)) {
                    values.push(text.slice(0, 100))
                }
            }
            for (const element of document.querySelectorAll('[aria-label],[placeholder],[title],[alt]')) {
                for (const attribute of ['aria-label', 'placeholder', 'title', 'alt']) {
                    const text = element.getAttribute(attribute)?.trim() ?? ''
                    if (text && !allowed.has(text) && pattern.test(text)) {
                        values.push(text.slice(0, 100))
                    }
                }
            }
            return values
        })
        expect(han, `Chinese text on ${route}`).toEqual([])
        await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
    }
    await page.goto('/settings')
    await expect(page).toHaveTitle('Settings · caomei-todo')

    mkdirSync('artifacts/ui/2026-12-09-i18n', { recursive: true })
    for (const route of ['/', '/lists', '/settings', '/calendar']) {
        await page.goto(route)
        for (const [width, height] of [[320, 640], [390, 844], [1440, 900]] as const) {
            await page.setViewportSize({ width, height })
            for (const scheme of ['light', 'dark'] as const) {
                await page.emulateMedia({ colorScheme: scheme })
                expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
                    .toBeLessThanOrEqual(1)
                const name = route === '/' ? 'home' : route.slice(1)
                await page.screenshot({ path: `artifacts/ui/2026-12-09-i18n/${name}-${width}-${scheme}.png` })
            }
        }
    }

    await page.goto('/calendar')
    await expect(page.getByText('I18n task')).toBeVisible()

    const anonymous = await browser.newContext()
    await anonymous.addCookies([{ name: 'caomei-todo-locale', value: 'en-US', domain: '127.0.0.1', path: '/' }])
    try {
        const anonPage = await anonymous.newPage()
        for (const route of ['/login', '/register', '/offline']) {
            await anonPage.goto(route)
            await expect(anonPage.locator('html')).toHaveAttribute('lang', 'en-US')
            const text = await anonPage.evaluate(() => document.body.innerText)
            expect(text, route).not.toMatch(/[\u4e00-\u9fff]/)
        }
    } finally {
        await anonymous.close()
    }

    await page.goto('/lists')
    await page.getByRole('main').getByRole('button', { name: 'New list' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await page.getByRole('dialog').innerText()).not.toMatch(/[\u4e00-\u9fff]/)
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

    await page.goto(`/lists/${list.id}`)
    await page.getByRole('button', { name: 'Share', exact: true }).first().click()
    await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible()
    expect(await page.getByRole('dialog').innerText()).not.toMatch(/[\u4e00-\u9fff]/)

    const session = await context.cookies()
    expect(session.some((cookie) => cookie.name === 'caomei-todo-locale' && cookie.value === 'en-US')).toBe(true)

    await context.addCookies([{ name: 'caomei-todo-locale', value: 'zh-CN', domain: '127.0.0.1', path: '/' }])
    await page.goto('/settings')
    await expect(page.getByText('数据导出、导入与账户信息。')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await context.close()
})
