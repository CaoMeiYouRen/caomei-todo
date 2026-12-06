import { expect, test } from '@playwright/test'

test('设置页使用 FileUpload 选择导入文件', async ({ page }) => {
    await page.goto('/settings')
    await page.locator('input[type="file"]').setInputFiles({
        name: 'caomei-todo-export.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ version: 1, app: 'caomei-todo' })),
    })

    await expect(page.getByText('caomei-todo-export.json')).toBeVisible()
    await expect(page.getByRole('button', { name: '开始导入' })).toBeEnabled()
})
