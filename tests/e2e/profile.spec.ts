import { expect, test } from '@playwright/test'
import { gotoHydrated, waitForHydration } from './hydration'

const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=',
    'base64',
)

test.skip(({ browserName }) => browserName === 'webkit', 'Headless WebKit 文件上传与长表单不稳定；Chromium / Firefox / mobile-chromium 已覆盖')

test('个人中心可更新名称、上传与移除头像', async ({ page }) => {
    await page.goto('/profile')
    await page.waitForLoadState('networkidle')
    const avatarConfig = await (await page.request.get('/api/profile/avatar-config')).json() as {
        maxSizeBytes: number
        maxSizeMb: number
    }
    expect(avatarConfig.maxSizeMb).toBe(5)
    expect(avatarConfig.maxSizeBytes).toBe(5 * 1024 * 1024)
    await expect(page.getByText('支持 JPEG / PNG / WebP，最大 5MB。')).toBeVisible()

    const nameInput = page.getByLabel('显示名称')
    const originalName = await nameInput.inputValue()
    const nextName = `${originalName} E2E`
    try {
        await nameInput.fill(nextName)
        await page.getByRole('button', { name: '保存' }).click()
        await expect(page.getByText('显示名称已更新。')).toBeVisible()
        await page.reload()
        await waitForHydration(page)
        await expect(page.getByLabel('显示名称')).toHaveValue(nextName)

        await page.locator('.profile-avatar input[type="file"]').setInputFiles({
            name: 'avatar.png',
            mimeType: 'image/png',
            buffer: PNG,
        })
        await expect(page.getByText('头像已更新。')).toBeVisible()
        await expect(page.locator('.profile-avatar img')).toBeVisible()

        await page.getByRole('button', { name: '移除头像' }).click()
        await expect(page.getByText('头像已移除。')).toBeVisible()
        await expect(page.locator('.profile-avatar img')).toHaveCount(0)
    } finally {
        await gotoHydrated(page, '/profile')
        const currentName = await page.getByLabel('显示名称').inputValue()
        if (currentName !== originalName) {
            await page.getByLabel('显示名称').fill(originalName)
            await page.getByRole('button', { name: '保存' }).click()
        }
        if (await page.getByRole('button', { name: '移除头像' }).count()) {
            await page.getByRole('button', { name: '移除头像' }).click()
        }
    }
})

test('修改密码表单校验新密码一致性', async ({ page }) => {
    await page.goto('/profile')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('当前密码').fill('old-password')
    await page.getByLabel('新密码', { exact: true }).fill('new-password')
    await page.getByLabel('确认新密码').fill('different-password')
    await page.getByRole('button', { name: '修改密码' }).click()
    await expect(page.getByText('两次输入的新密码不一致')).toBeVisible()
})

test('侧栏个人中心入口位于设置上方并可跳转', async ({ page }, testInfo) => {
    await page.goto('/settings')
    await page.waitForLoadState('networkidle')
    const mobile = testInfo.project.name === 'mobile-chromium'
    if (mobile) {
        await page.getByRole('button', { name: '打开导航' }).click()
    }
    const footer = page.locator(mobile ? '.drawer-footer' : '.sidebar-footer')
    const links = footer.getByRole('link')
    await expect(links).toHaveCount(2)
    await expect(links.nth(0)).toContainText('个人中心')
    await expect(links.nth(1)).toContainText('设置')
    await links.nth(0).click()
    await expect(page).toHaveURL(/\/profile$/)
    await expect(page.locator('.profile-page')).toBeVisible()
})
