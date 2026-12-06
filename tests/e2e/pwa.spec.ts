import { expect, test } from '@playwright/test'

test('PWA manifest、Service Worker 与离线回退可用', async ({ browserName, context, page }) => {
    test.skip(browserName !== 'chromium', 'Installability CDP 仅 Chromium 可用')
    await page.goto('/login')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')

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

    await context.setOffline(true)
    await page.goto('/some-offline-route')
    await expect(page.getByRole('heading', { name: '当前离线' })).toBeVisible()
})
