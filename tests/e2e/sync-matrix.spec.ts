import { devices, expect, test, type Page } from '@playwright/test'

interface TaskItem {
    id: string
    title: string
    status: string
}

async function waitForSseConnected(page: Page): Promise<void> {
    await expect(page.locator('.sync-status[data-sse="connected"]').first()).toBeAttached({ timeout: 15_000 })
}

async function expectVisibleWithin(page: Page, locator: ReturnType<Page['locator']>, budgetMs = 3000): Promise<number> {
    const started = Date.now()
    await expect(locator.first()).toBeVisible({ timeout: budgetMs })
    return Date.now() - started
}

test('双端同步矩阵：新建 / 修改 / 完成 / 批量 / 拖拽 / 删除均 3 秒内可见', async ({ browser, context, page }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(120_000)
    const suffix = Date.now().toString(36)
    let listId = ''
    let mobileContext: Awaited<ReturnType<typeof browser.newContext>> | null = null

    try {
        await page.request.put('/api/settings/preferences', { data: { addToTop: false, confirmDelete: false } })
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 双端 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const seed = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `初始任务 ${suffix}` },
        })).json() as TaskItem

        const storageState = await context.storageState()
        mobileContext = await browser.newContext({
            ...devices['Pixel 7'],
            baseURL: 'http://127.0.0.1:3000',
            storageState,
        })
        const mobile = await mobileContext.newPage()

        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(`/lists/${listId}`)
        await mobile.goto(`/lists/${listId}`)
        await expect(page.locator('.task-item').filter({ hasText: seed.title })).toBeVisible()
        await expect(mobile.locator('.task-item').filter({ hasText: seed.title })).toBeVisible()
        await Promise.all([waitForSseConnected(page), waitForSseConnected(mobile)])

        // 新建：桌面创建 -> 移动端 <3s 可见。
        const createTitle = `双端新建 ${suffix}`
        const input = page.getByLabel('快捷添加任务标题')
        await input.fill(createTitle)
        const createStarted = Date.now()
        await input.press('Enter')
        await expectVisibleWithin(mobile, mobile.locator('.task-item').filter({ hasText: createTitle }))
        expect(Date.now() - createStarted).toBeLessThan(3000)

        // 修改：移动端进入详情改名 -> 桌面 <3s 可见。
        await mobile.locator('.task-item').filter({ hasText: createTitle }).locator('.task-item__main').click()
        await mobile.waitForURL(/\/tasks\//)
        const titleInput = mobile.locator('.task-detail__title-input')
        await expect(titleInput).toBeVisible()
        const updatedTitle = `双端修改 ${suffix}`
        await titleInput.fill(updatedTitle)
        const updateStarted = Date.now()
        await titleInput.press('Enter')
        await expectVisibleWithin(page, page.locator('.task-item').filter({ hasText: updatedTitle }))
        expect(Date.now() - updateStarted).toBeLessThan(3000)

        // 完成：移动端勾选 -> 桌面已完成计数 <3s 更新。
        await mobile.goBack()
        const updatedRow = mobile.locator('.task-item').filter({ hasText: updatedTitle })
        await expect(updatedRow).toBeVisible()
        const toggleStarted = Date.now()
        await updatedRow.locator('.task-item__check').click()
        await expect(page.locator('.completed-toggle')).toContainText('已完成 1', { timeout: 3000 })
        expect(Date.now() - toggleStarted).toBeLessThan(3000)

        // 批量：桌面批量完成 -> 移动端计数 <3s 更新。
        const batchTitle = `双端批量 ${suffix}`
        await input.fill(batchTitle)
        await input.press('Enter')
        await expect(mobile.locator('.task-item').filter({ hasText: batchTitle })).toBeVisible()
        await page.getByRole('button', { name: '选择', exact: true }).click()
        await page.locator('.task-item').filter({ hasText: batchTitle }).locator('.task-item__select').click()
        const batchStarted = Date.now()
        await page.locator('.batch-bar').getByRole('button', { name: '完成' }).click()
        await expect(mobile.locator('.completed-toggle')).toContainText('已完成 2', { timeout: 3000 })
        expect(Date.now() - batchStarted).toBeLessThan(3000)

        // 拖拽：桌面手动排序 -> 移动端顺序 <3s 同步。
        const dragA = `拖动 A ${suffix}`
        const dragB = `拖动 B ${suffix}`
        await input.fill(dragA)
        await input.press('Enter')
        await input.fill(dragB)
        await input.press('Enter')
        await expect(mobile.locator('.task-item').filter({ hasText: '拖动' }).locator('.task-item__title')).toHaveText([dragA, dragB])
        const handle = page.locator('.task-item').filter({ hasText: dragA }).locator('.drag-handle')
        const target = page.locator('.task-item').filter({ hasText: dragB })
        const handleBox = await handle.boundingBox()
        const targetBox = await target.boundingBox()
        expect(handleBox).not.toBeNull()
        expect(targetBox).not.toBeNull()
        const dragStarted = Date.now()
        if (handleBox && targetBox) {
            await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
            await page.mouse.down()
            await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2 + 12, { steps: 14 })
            await page.mouse.up()
        }
        await expect(mobile.locator('.task-item').filter({ hasText: '拖动' }).locator('.task-item__title')).toHaveText([dragB, dragA], { timeout: 3000 })
        expect(Date.now() - dragStarted).toBeLessThan(3000)

        // 删除：桌面详情删除 -> 移动端 <3s 移除。
        const deleteRow = page.locator('.task-item').filter({ hasText: dragB })
        await deleteRow.locator('.task-item__main').click()
        await expect(page.locator('.task-detail')).toBeVisible()
        const deleteStarted = Date.now()
        await page.getByRole('button', { name: '删除任务' }).click()
        await expect(mobile.locator('.task-item').filter({ hasText: dragB })).toHaveCount(0, { timeout: 3000 })
        expect(Date.now() - deleteStarted).toBeLessThan(3000)
    } finally {
        await mobileContext?.close()
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
