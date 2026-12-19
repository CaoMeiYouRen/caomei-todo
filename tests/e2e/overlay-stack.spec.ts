import { expect, test, type Page } from '@playwright/test'

async function zIndex(page: Page, selector: string): Promise<number> {
    const value = await page.locator(selector).evaluate((element) => getComputedStyle(element).zIndex)
    return Number(value)
}

test('智能清单抽屉内弹窗由默认浮层栈自动置顶', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''
    try {
        await page.setViewportSize({ width: 1440, height: 900 })
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 嵌套浮层 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `嵌套浮层任务 ${suffix}` },
        })).json() as { id: string }
        taskId = task.id

        await page.goto('/smart/all')
        await page.waitForLoadState('networkidle')
        const row = page.locator('.task-item').filter({ hasText: `嵌套浮层任务 ${suffix}` }).first()
        await expect(row).toBeVisible()
        await row.locator('.task-item__main').click()

        const drawer = page.locator('.caomei-drawer__content')
        await expect(drawer).toBeVisible()
        const deleteButton = page.getByRole('button', { name: '删除任务' })
        await expect(deleteButton).toBeVisible()
        const drawerZ = await zIndex(page, '.caomei-drawer__content')
        const drawerOverlayZ = await zIndex(page, '.caomei-drawer__overlay')

        await deleteButton.click()
        const dialog = page.locator('.caomei-dialog__content')
        await expect(dialog).toContainText('删除任务')
        const dialogZ = await zIndex(page, '.caomei-dialog__content')
        const dialogOverlayZ = await zIndex(page, '.caomei-dialog__overlay')

        expect(dialogOverlayZ).toBeGreaterThan(drawerOverlayZ)
        expect(dialogOverlayZ).toBeGreaterThan(drawerZ)
        expect(dialogZ).toBeGreaterThan(dialogOverlayZ)
        await dialog.getByRole('button', { name: '取消' }).click()
        await expect(dialog).toBeHidden()
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('移动导航抽屉内新建列表弹窗由默认浮层栈自动置顶', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/lists')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '打开导航' }).click()

    const drawer = page.locator('.caomei-drawer__content')
    await expect(drawer).toBeVisible()
    const drawerZ = await zIndex(page, '.caomei-drawer__content')
    const drawerOverlayZ = await zIndex(page, '.caomei-drawer__overlay')

    await drawer.getByRole('button', { name: '新建列表' }).click()
    const dialog = page.locator('.caomei-dialog__content')
    await expect(dialog).toContainText('新建列表')
    const dialogZ = await zIndex(page, '.caomei-dialog__content')
    const dialogOverlayZ = await zIndex(page, '.caomei-dialog__overlay')

    expect(dialogOverlayZ).toBeGreaterThan(drawerOverlayZ)
    expect(dialogOverlayZ).toBeGreaterThan(drawerZ)
    expect(dialogZ).toBeGreaterThan(dialogOverlayZ)
    await dialog.getByRole('button', { name: '取消' }).click()
    await expect(dialog).toBeHidden()
})
