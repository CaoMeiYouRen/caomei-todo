import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

const outDir = 'artifacts/ui-audit/2026-12-24-c2'

test('C2.3 桌面 / 移动亮暗布局、安全区、100dvh、触摸目标与软键盘视口审计', async ({ browser, context }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(180_000)
    mkdirSync(resolve(process.cwd(), outDir), { recursive: true })
    const storageState = await context.storageState()
    const suffix = Date.now().toString(36)
    const list = await (await context.request.post('/api/lists', {
        data: { name: `C2 移动体验 ${suffix}` },
    })).json() as { id: string }
    const longTitle = 'C2 移动端长标题边界验证，用于检查标题省略与横向溢出以及触摸目标可达性'
    const task = await (await context.request.post(`/api/lists/${list.id}/tasks`, {
        data: { title: longTitle, dueAt: new Date().toISOString() },
    })).json() as { id: string }
    const metrics: Array<Record<string, unknown>> = []

    try {
        const combos = [
            { locale: 'zh-CN' as const, theme: 'light' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
            { locale: 'zh-CN' as const, theme: 'dark' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
            { locale: 'en-US' as const, theme: 'light' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
            { locale: 'en-US' as const, theme: 'dark' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
            { locale: 'zh-CN' as const, theme: 'light' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
            { locale: 'zh-CN' as const, theme: 'dark' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
            { locale: 'en-US' as const, theme: 'light' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
            { locale: 'en-US' as const, theme: 'dark' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
        ]
        for (const combo of combos) {
            const pageContext = await browser.newContext({
                baseURL: 'http://127.0.0.1:3000',
                storageState,
                viewport: { width: combo.viewport.width, height: combo.viewport.height },
                hasTouch: combo.viewport.name === 'mobile',
                isMobile: combo.viewport.name === 'mobile',
            })
            try {
                await pageContext.addCookies([{ name: 'caomei-todo-locale', value: combo.locale, domain: '127.0.0.1', path: '/' }])
                await pageContext.addInitScript((mode) => {
                    localStorage.setItem('caomei-todo-theme', mode)
                }, combo.theme)
                const page = await pageContext.newPage()
                const pageErrors: string[] = []
                const consoleErrors: string[] = []
                page.on('pageerror', (error) => pageErrors.push(error.message))
                page.on('console', (message) => {
                    if (message.type() === 'error') {
                        consoleErrors.push(message.text())
                    }
                })
                await page.goto(`/lists/${list.id}`)
                await page.waitForLoadState('networkidle')
                await expect(page.locator('html')).toHaveAttribute('data-theme', combo.theme)
                await expect(page.locator('.task-item').filter({ hasText: longTitle })).toBeVisible()

                const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
                expect(overflow, `${combo.viewport.name}/${combo.theme}/${combo.locale}`).toBeLessThanOrEqual(1)
                const layout = await page.evaluate(() => {
                    const rootStyle = getComputedStyle(document.documentElement)
                    const input = document.querySelector<HTMLInputElement>('.add-task-row__input')
                    const tabbar = document.querySelector<HTMLElement>('.app-tabbar')
                    const shell = document.querySelector<HTMLElement>('.app-shell')
                    const rect = (selector: string) => {
                        const node = document.querySelector<HTMLElement>(selector)
                        if (!node) {
                            return null
                        }
                        const box = node.getBoundingClientRect()
                        return { width: Math.round(box.width), height: Math.round(box.height), display: getComputedStyle(node).display }
                    }
                    return {
                        vvHeight: rootStyle.getPropertyValue('--app-vv-height').trim(),
                        shellMinHeight: shell ? getComputedStyle(shell).minHeight : '',
                        bodyMinHeight: getComputedStyle(document.body).minHeight,
                        inputFontSize: input ? getComputedStyle(input).fontSize : null,
                        tabbarDisplay: tabbar ? getComputedStyle(tabbar).display : null,
                        tabbarPadBottom: tabbar ? getComputedStyle(tabbar).paddingBottom : null,
                        check: rect('.task-item__check'),
                        star: rect('.task-item__star'),
                        drag: rect('.task-item__drag'),
                        menu: rect('.mobile-menu-button'),
                        rowOverflow: document.querySelector('.task-item__main')!.scrollWidth - document.querySelector('.task-item__main')!.clientWidth,
                    }
                })
                expect(layout.vvHeight).toBe(`${combo.viewport.height}px`)
                expect(layout.bodyMinHeight).not.toBe('')
                if (combo.viewport.name === 'mobile') {
                    expect(layout.inputFontSize).toBe('16px')
                    for (const target of [layout.check, layout.star, layout.drag, layout.menu]) {
                        expect(target).not.toBeNull()
                        expect(target!.width).toBeGreaterThanOrEqual(44)
                        expect(target!.height).toBeGreaterThanOrEqual(44)
                    }
                    expect(layout.tabbarDisplay).not.toBe('none')
                }
                expect(pageErrors, JSON.stringify(combo)).toEqual([])
                expect(consoleErrors, JSON.stringify(combo)).toEqual([])

                const file = `${outDir}/mobile-${combo.viewport.name}-${combo.theme}-${combo.locale}.png`
                await page.screenshot({ path: resolve(process.cwd(), file) })
                metrics.push({
                    ...combo,
                    file,
                    overflow,
                    layout,
                    pageErrors,
                    consoleErrors,
                })
            } finally {
                await pageContext.close()
            }
        }

        // 320 / 768 / 1024 宽度回归无横向溢出。
        const widthResults: Array<{ width: number, overflow: number }> = []
        for (const width of [320, 768, 1024]) {
            await context.addCookies([{ name: 'caomei-todo-locale', value: 'zh-CN', domain: '127.0.0.1', path: '/' }])
            const page = context.pages()[0] ?? await context.newPage()
            await page.setViewportSize({ width, height: 900 })
            await page.goto(`/lists/${list.id}`)
            await page.waitForLoadState('networkidle')
            await expect(page.locator('.task-item').filter({ hasText: longTitle })).toBeVisible()
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
            expect(overflow, `width ${width}`).toBeLessThanOrEqual(1)
            widthResults.push({ width, overflow })
        }

        // 模拟软键盘压缩视口：输入框聚焦后 --app-vv-height 跟随 visualViewport，且不横向溢出。
        const keyboardPage = context.pages()[0] ?? await context.newPage()
        await keyboardPage.setViewportSize({ width: 390, height: 844 })
        await keyboardPage.goto(`/lists/${list.id}`)
        await keyboardPage.waitForLoadState('networkidle')
        await keyboardPage.locator('.add-task-row__input').focus()
        await keyboardPage.setViewportSize({ width: 390, height: 480 })
        await keyboardPage.waitForTimeout(300)
        const keyboard = await keyboardPage.evaluate(() => ({
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            vvHeight: getComputedStyle(document.documentElement).getPropertyValue('--app-vv-height').trim(),
            inputFontSize: getComputedStyle(document.querySelector('.add-task-row__input')!).fontSize,
        }))
        expect(keyboard.overflow).toBeLessThanOrEqual(1)
        expect(keyboard.vvHeight).toBe('480px')
        expect(keyboard.inputFontSize).toBe('16px')
        await keyboardPage.screenshot({ path: resolve(process.cwd(), outDir, 'mobile-keyboard-viewport.png') })

        writeFileSync(resolve(process.cwd(), outDir, 'mobile-metrics.json'), `${JSON.stringify({
            cells: metrics,
            widthResults,
            keyboard,
            generatedAt: new Date().toISOString(),
        }, null, 2)}\n`)
    } finally {
        await context.request.delete(`/api/tasks/${task.id}`).catch(() => undefined)
        await context.request.delete(`/api/lists/${list.id}`).catch(() => undefined)
    }
})
