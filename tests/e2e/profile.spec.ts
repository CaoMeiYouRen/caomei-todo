import { expect, test } from '@playwright/test'

const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=',
    'base64',
)

test.skip(({ browserName }) => browserName === 'webkit', 'Headless WebKit 文件上传与长表单不稳定；Chromium / Firefox / mobile-chromium 已覆盖')

test('个人中心可更新名称、上传与移除头像', async ({ page }) => {
    await page.goto('/profile')
    await page.waitForLoadState('networkidle')

    const nameInput = page.getByLabel('显示名称')
    const originalName = await nameInput.inputValue()
    const nextName = `${originalName} E2E`
    try {
        await nameInput.fill(nextName)
        await page.getByRole('button', { name: '保存' }).click()
        await expect(page.getByText('显示名称已更新。')).toBeVisible()
        await page.reload()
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
        await page.goto('/profile')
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
