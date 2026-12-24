import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

const outDir = 'artifacts/ui-audit/2026-12-24-u1'

test('B41 设置页非 auto 主题整页加载无 hydration mismatch（桌面 / 移动 × 亮暗 × zh/en）', async ({ browser, context }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(120_000)
    mkdirSync(resolve(process.cwd(), outDir), { recursive: true })
    const storageState = await context.storageState()
    const metrics: Array<Record<string, unknown>> = []

    for (const locale of ['zh-CN', 'en-US'] as const) {
        for (const theme of ['light', 'dark'] as const) {
            for (const viewport of [
                { name: 'desktop', width: 1440, height: 900 },
                { name: 'mobile', width: 390, height: 844 },
            ]) {
                const pageContext = await browser.newContext({
                    baseURL: 'http://127.0.0.1:3000',
                    storageState,
                    viewport: { width: viewport.width, height: viewport.height },
                })
                try {
                    await pageContext.addCookies([{
                        name: 'caomei-todo-locale',
                        value: locale,
                        domain: '127.0.0.1',
                        path: '/',
                    }])
                    await pageContext.addInitScript((mode) => {
                        localStorage.setItem('caomei-todo-theme', mode)
                    }, theme)
                    const page = await pageContext.newPage()
                    const messages: Array<{ type: string, text: string }> = []
                    const pageErrors: string[] = []
                    page.on('console', (message) => messages.push({ type: message.type(), text: message.text() }))
                    page.on('pageerror', (error) => pageErrors.push(error.message))
                    await page.goto('/settings')
                    await page.waitForLoadState('networkidle')
                    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
                    const themeSelect = page.getByLabel(locale === 'zh-CN' ? '主题' : 'Theme')
                    await expect(themeSelect).toBeVisible()
                    const labels = locale === 'zh-CN'
                        ? { light: '浅色', dark: '深色' }
                        : { light: 'Light', dark: 'Dark' }
                    const expectedLabel = labels[theme]
                    await expect(themeSelect).toContainText(expectedLabel)

                    const hydrationIssues = messages.filter((message) => /hydration|mismatch/i.test(message.text))
                    const consoleErrors = messages.filter((message) => message.type === 'error')
                    expect(hydrationIssues, `${locale}/${theme}/${viewport.name}: ${JSON.stringify(hydrationIssues)}`).toEqual([])
                    expect(consoleErrors, `${locale}/${theme}/${viewport.name}: ${JSON.stringify(consoleErrors)}`).toEqual([])
                    expect(pageErrors, `${locale}/${theme}/${viewport.name}`).toEqual([])
                    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
                    expect(overflow, `${locale}/${theme}/${viewport.name} 横向溢出`).toBeLessThanOrEqual(1)
                    const file = `${outDir}/b41-settings-${viewport.name}-${theme}-${locale}.png`
                    await page.screenshot({ path: resolve(process.cwd(), file), fullPage: false })
                    metrics.push({
                        locale,
                        theme,
                        viewport: viewport.name,
                        expectedLabel,
                        htmlDataTheme: await page.locator('html').getAttribute('data-theme'),
                        themeSelectText: (await themeSelect.textContent())?.trim(),
                        overflow,
                        consoleErrors: consoleErrors.map((message) => message.text),
                        hydrationIssues,
                        pageErrors,
                        screenshot: file,
                    })
                } finally {
                    await pageContext.close()
                }
            }
        }
    }

    writeFileSync(resolve(process.cwd(), outDir, 'b41-metrics.json'), `${JSON.stringify({ cells: metrics }, null, 2)}\n`)
})
