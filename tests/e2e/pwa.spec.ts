import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

const outDir = 'artifacts/ui-audit/2026-12-24-c2'

test('PWA manifest、Service Worker、离线回退与安装 / 更新提示', async ({ browserName, context, page }) => {
    test.skip(browserName !== 'chromium', 'Installability CDP 仅 Chromium 可用')
    mkdirSync(resolve(process.cwd(), outDir), { recursive: true })
    await page.goto('/')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/)

    const manifest = await page.evaluate(async () => {
        const response = await fetch('/manifest.webmanifest')
        return response.json()
    })
    expect(manifest.name).toBe('caomei-todo')
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2)
    expect(manifest.display).toBe('standalone')

    const client = await context.newCDPSession(page)
    await client.send('Page.enable')
    const { installabilityErrors } = await client.send('Page.getInstallabilityErrors')
    expect(installabilityErrors).toEqual([])

    await page.evaluate(async () => {
        await navigator.serviceWorker.ready
    })
    await page.reload()
    await page.waitForLoadState('networkidle')

    // 安装提示：模拟 Chromium beforeinstallprompt。
    await page.evaluate(() => {
        const w = window as Window & { __installPromptCalls?: number }
        w.__installPromptCalls = 0
        const event = new Event('beforeinstallprompt') as Event & {
            prompt: () => Promise<void>
            userChoice: Promise<{ outcome: 'accepted', platform: string }>
        }
        event.prompt = async () => {
            w.__installPromptCalls = (w.__installPromptCalls ?? 0) + 1
        }
        event.userChoice = Promise.resolve({ outcome: 'accepted' as const, platform: 'web' })
        window.dispatchEvent(event)
    })
    const installPrompt = page.locator('.pwa-prompt').filter({ hasText: '安装 caomei-todo' })
    await expect(installPrompt).toBeVisible()
    await page.screenshot({ path: resolve(process.cwd(), outDir, 'pwa-install-prompt.png') })
    await installPrompt.getByRole('button', { name: '安装', exact: true }).click()
    await expect(installPrompt).toHaveCount(0)
    expect(await page.evaluate(() => (window as Window & { __installPromptCalls?: number }).__installPromptCalls)).toBe(1)

    // 更新提示：已有 controller 时触发 controllerchange。
    await page.evaluate(() => {
        navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))
    })
    const updatePrompt = page.locator('.pwa-prompt').filter({ hasText: '发现新版本' })
    await expect(updatePrompt).toBeVisible()
    await page.screenshot({ path: resolve(process.cwd(), outDir, 'pwa-update-prompt.png') })
    await updatePrompt.getByRole('button', { name: '取消' }).click()
    await expect(updatePrompt).toHaveCount(0)

    await context.setOffline(true)
    await page.goto('/some-offline-route')
    await expect(page.getByRole('heading', { name: '当前离线' })).toBeVisible()
})
