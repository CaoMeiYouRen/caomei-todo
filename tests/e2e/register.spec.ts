import { expect, test } from '@playwright/test'

test('注册关闭时显示提示', async ({ page }) => {
    await page.goto('/register')
    await expect(page.getByRole('heading', { name: '注册已关闭' })).toBeVisible()
    await expect(page.getByRole('link', { name: '返回登录' })).toBeVisible()
})
