import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const outDir = 'artifacts/ui/2026-12-26-b13-en-us-long-copy'
const longListName = 'Quarterly Product Launch Readiness and Cross-Functional Dependencies Review'
const longTaskTitle = 'Coordinate launch readiness review across design, engineering, legal, support, and regional marketing teams'
const longTaskNotes = 'This task tracks the complete launch readiness checklist, including API contract review, rollback planning, offline queue impact, accessibility sign-off, localization review, release notes, and customer communication timing across every region.'

interface MetricsCell {
    locale: 'en-US'
    theme: 'light' | 'dark'
    viewport: string
    page: string
    path: string
    overflow: number
    clipped: string[]
    keyTexts: string[]
    pageErrors: string[]
    consoleErrors: string[]
    screenshot: string
}

async function collectLayout(page: Page): Promise<{ overflow: number, clipped: string[] }> {
    return await page.evaluate(() => {
        const selectors = 'h1, h2, h3, button, label, .review-page__state'
        const clipped: string[] = []
        for (const element of document.querySelectorAll<HTMLElement>(selectors)) {
            // 列表头长标题按设计单行省略（用户内容）；此处只检查 UI 文案 / 控件不被截断。
            if (element.matches('.task-list-header__text h1')) {
                continue
            }
            const style = getComputedStyle(element)
            if (style.display === 'none' || style.visibility === 'hidden' || element.getClientRects().length === 0) {
                continue
            }
            const text = (element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim()
            if (!text) {
                continue
            }
            const clipsX = (style.overflowX === 'hidden' || style.overflowX === 'clip')
                && element.scrollWidth > element.clientWidth + 1
            const clipsY = (style.overflowY === 'hidden' || style.overflowY === 'clip')
                && element.scrollHeight > element.clientHeight + 1
            if (clipsX || clipsY) {
                clipped.push(`${element.tagName.toLowerCase()}[${element.className}]: ${text.slice(0, 80)}`)
            }
        }
        return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            clipped,
        }
    })
}

test('en-US 长文案真实 Chromium 回归：关键页面亮暗 / 视口无横向溢出与关键文案截断', async ({ browser, context, page: seedPage }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(240_000)
    mkdirSync(resolve(process.cwd(), outDir), { recursive: true })
    const storageState = await context.storageState()
    const baseURL = String(test.info().project.use.baseURL ?? 'http://127.0.0.1:3000')
    const hostname = new URL(baseURL).hostname
    const suffix = Date.now().toString(36)
    const list = await (await seedPage.request.post('/api/lists', {
        data: { name: `${longListName} ${suffix}` },
    })).json() as { id: string }
    const task = await (await seedPage.request.post(`/api/lists/${list.id}/tasks`, {
        data: { title: `${longTaskTitle} ${suffix}`, notes: longTaskNotes, importance: 1 },
    })).json() as { id: string }
    const metrics: MetricsCell[] = []

    const targets = [
        {
            name: 'list',
            path: `/lists/${list.id}`,
            ready: (targetPage: Page) => targetPage.locator('.task-item').first(),
            keyTexts: ['Sort', 'Share', 'Copy list', 'Manual'],
        },
        {
            name: 'settings',
            path: '/settings',
            ready: (targetPage: Page) => targetPage.getByRole('heading', { name: 'General', exact: true }),
            keyTexts: ['Settings', 'General', 'Appearance', 'Notifications', 'Theme'],
        },
        {
            name: 'task-create',
            path: `/tasks/new?list=${list.id}`,
            ready: (targetPage: Page) => targetPage.locator('.task-create'),
            keyTexts: ['New task', 'Notes', 'Steps', 'Save task'],
        },
        {
            name: 'task-detail',
            path: `/tasks/${task.id}`,
            ready: (targetPage: Page) => targetPage.locator('.task-detail').first(),
            keyTexts: ['Due', 'Steps', 'Notes'],
        },
        {
            name: 'ai-review',
            path: '/ai/review',
            ready: (targetPage: Page) => targetPage.locator('.review-page__state').first(),
            keyTexts: ['AI review', 'No tasks awaiting review'],
        },
    ] as const

    try {
        for (const theme of ['light', 'dark'] as const) {
            for (const viewport of [
                { name: 'mobile', width: 390, height: 844 },
                { name: 'desktop', width: 1440, height: 900 },
            ]) {
                const pageContext = await browser.newContext({
                    baseURL,
                    storageState,
                    viewport: { width: viewport.width, height: viewport.height },
                })
                try {
                    await pageContext.addCookies([{
                        name: 'caomei-todo-locale',
                        value: 'en-US',
                        domain: hostname,
                        path: '/',
                    }])
                    await pageContext.addInitScript((mode) => {
                        localStorage.setItem('caomei-todo-theme', mode)
                    }, theme)
                    const page = await pageContext.newPage()
                    const pageErrors: string[] = []
                    const consoleErrors: string[] = []
                    page.on('pageerror', (error) => pageErrors.push(error.message))
                    page.on('console', (message) => {
                        if (message.type() === 'error') {
                            consoleErrors.push(message.text())
                        }
                    })

                    for (const target of targets) {
                        await page.goto(target.path)
                        await page.waitForLoadState('networkidle')
                        await expect(target.ready(page), `${theme}/${viewport.name}/${target.name}`).toBeVisible({ timeout: 15_000 })
                        await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
                        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
                        const bodyText = await page.locator('body').innerText()
                        const keyTexts: string[] = []
                        for (const text of target.keyTexts) {
                            expect(bodyText, `${theme}/${viewport.name}/${target.name} 缺少 ${text}`).toContain(text)
                            keyTexts.push(text)
                        }
                        if (target.name === 'list') {
                            await expect(page.getByLabel('Quick-add task title')).toBeVisible()
                        }
                        if (target.name === 'task-detail') {
                            await expect(page.locator('.task-detail__title-input').first()).toHaveValue(`${longTaskTitle} ${suffix}`)
                            await expect(page.locator('.task-detail textarea').first()).toHaveValue(longTaskNotes)
                        }
                        const layout = await collectLayout(page)
                        const file = `${outDir}/${target.name}-${viewport.name}-${theme}.png`
                        await page.screenshot({ path: resolve(process.cwd(), file) })
                        metrics.push({
                            locale: 'en-US',
                            theme,
                            viewport: viewport.name,
                            page: target.name,
                            path: target.path,
                            overflow: layout.overflow,
                            clipped: layout.clipped,
                            keyTexts,
                            pageErrors,
                            consoleErrors,
                            screenshot: file,
                        })
                        expect(layout.overflow, `${theme}/${viewport.name}/${target.name} 横向溢出`).toBeLessThanOrEqual(1)
                        expect(layout.clipped, `${theme}/${viewport.name}/${target.name} 关键文案截断`).toEqual([])
                        expect(pageErrors, `${theme}/${viewport.name}/${target.name}`).toEqual([])
                        expect(consoleErrors, `${theme}/${viewport.name}/${target.name}`).toEqual([])
                    }
                } finally {
                    await pageContext.close()
                }
            }
        }
    } finally {
        await seedPage.request.delete(`/api/tasks/${task.id}`).catch(() => undefined)
        await seedPage.request.delete(`/api/lists/${list.id}`).catch(() => undefined)
        writeFileSync(resolve(process.cwd(), outDir, 'metrics.json'), `${JSON.stringify({
            locale: 'en-US',
            browser: 'chromium',
            generatedAt: new Date().toISOString(),
            cells: metrics,
        }, null, 2)}\n`)
    }
})
