import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated } from './hydration'

test.skip(({ browserName }) => browserName === 'webkit', 'Headless WebKit 设置页长表单与网络请求不稳定；Chromium / Firefox / mobile-chromium 已覆盖')

interface ChannelResponse {
    id: string
}

async function clearChannels(page: Page): Promise<void> {
    const channels = await (await page.request.get('/api/notification-channels')).json() as ChannelResponse[]
    for (const channel of channels) {
        await page.request.delete(`/api/notification-channels/${channel.id}`)
    }
}

test('设置页使用 FileUpload 选择导入文件', async ({ page }) => {
    await page.goto('/settings')
    await page.waitForLoadState('networkidle')
    const fileInput = page.getByRole('region', { name: '导入 JSON' }).locator('input[type="file"]')
    await fileInput.setInputFiles({
        name: 'caomei-todo-export.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ version: 1, app: 'caomei-todo' })),
    })
    await fileInput.dispatchEvent('change')

    await expect(page.getByText('caomei-todo-export.json')).toBeVisible()
    await expect(page.getByRole('button', { name: '开始导入' })).toBeEnabled()
})

test('设置页切换主题', async ({ page }) => {
    await gotoHydrated(page, '/settings')
    await page.getByLabel('主题').click()
    await page.locator('[role="listbox"]:visible').getByRole('option', { name: '深色' }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.getByLabel('主题').click()
    await page.locator('[role="listbox"]:visible').getByRole('option', { name: '浅色' }).click()
    await expect(page.locator('html')).not.toHaveClass(/dark/)
})

test('外部通道配置、测试提醒与投递记录', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Headless WebKit 长页面表单交互不稳定；Chromium / Firefox / mobile-chromium 已覆盖')
    await clearChannels(page)
    await gotoHydrated(page, '/settings')
    await expect(page.getByRole('heading', { name: '外部通道' })).toBeVisible()

    const form = page.locator('.notify-form')
    await form.getByRole('combobox', { name: '类型', exact: true }).click()
    await page.locator('[role="listbox"]:visible').getByRole('option', { name: 'ntfy', exact: true }).click()
    await form.getByLabel('推送地址').fill('https://ntfy.sh')
    await form.getByLabel('主题').fill(`e2e-${Date.now()}`)
    await form.getByRole('button', { name: '添加通道' }).click()

    const channel = page.locator('.notify-channel').last()
    await expect(channel).toContainText('ntfy')

    await page.locator('.notify-inline').getByRole('combobox').click()
    await page.locator('[role="listbox"]:visible').getByRole('option', { name: '浏览器推送' }).click()
    await page.locator('.notify-inline').getByRole('button', { name: '发送测试提醒' }).click()
    await expect(page.getByText(/测试失败/)).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('.notify-delivery').first()).toBeVisible()

    await channel.getByRole('button', { name: '删除' }).click()
    await expect(page.locator('.notify-channel')).toHaveCount(0)
})

test('投递记录分页接口边界与设置页加载更多', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Headless WebKit 设置页长表单与网络请求不稳定；Chromium / Firefox / mobile-chromium 已覆盖')
    const invalidPage = await page.request.get('/api/reminders/deliveries?page=0')
    expect(invalidPage.status()).toBe(400)
    const invalidLimit = await page.request.get('/api/reminders/deliveries?limit=51')
    expect(invalidLimit.status()).toBe(400)

    for (let index = 0; index < 21; index += 1) {
        const response = await page.request.post('/api/reminders/test', { data: { channel: 'webpush' } })
        expect(response.ok()).toBe(true)
    }
    const firstPage = await page.request.get('/api/reminders/deliveries?page=1&limit=20')
    expect(firstPage.ok()).toBe(true)
    const payload = await firstPage.json() as { items: Array<{ id: string, source: string }>, page: number, limit: number, total: number, hasMore: boolean }
    expect(payload.page).toBe(1)
    expect(payload.limit).toBe(20)
    expect(payload.items).toHaveLength(20)
    expect(payload.total).toBeGreaterThanOrEqual(21)
    expect(payload.hasMore).toBe(true)

    await gotoHydrated(page, '/settings')
    await expect(page.locator('.notify-delivery').first()).toBeVisible()
    const before = await page.locator('.notify-delivery').count()
    expect(before).toBeLessThanOrEqual(20)
    const loadMore = page.getByRole('button', { name: '加载更多' })
    await expect(loadMore).toBeVisible()
    await loadMore.click()
    await expect.poll(() => page.locator('.notify-delivery').count(), { timeout: 10_000 }).toBeGreaterThan(before)
})
