import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const PASSWORD = 'sharing-test-password'

interface ListSummary {
    id: string
}

interface TaskSummary {
    id: string
}

async function signUp(context: BrowserContext, email: string): Promise<void> {
    const response = await context.request.post('/api/auth/sign-up/email', {
        data: { email, password: PASSWORD, name: email.split('@')[0] },
    })
    expect(response.ok(), await response.text()).toBeTruthy()
}

async function share(context: BrowserContext, owner: BrowserContext, listId: string, role: 'editor' | 'viewer'): Promise<void> {
    const invite = await (await owner.request.post(`/api/lists/${listId}/invites`, { data: { role } })).json() as { code: string }
    expect((await context.request.post('/api/list-invites/redeem', { data: { code: invite.code } })).ok()).toBeTruthy()
}

async function expectReadonly(page: Page): Promise<void> {
    await expect(page.locator('.task-detail__readonly')).toBeVisible()
    await expect(page.locator('.task-detail__title-input')).toHaveCount(0)
    await expect(page.locator('.task-detail__notes--readonly')).toBeVisible()
    await expect(page.locator('.task-detail textarea')).toHaveCount(0)
    await expect(page.locator('.task-detail__star')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '删除任务' })).toHaveCount(0)
    await expect(page.locator('.step-add')).toHaveCount(0)
    await expect(page.locator('.tag-add')).toHaveCount(0)
    await expect(page.locator('.quick-action')).toHaveCount(0)
    await expect(page.locator('.reminder-form')).toHaveCount(0)
    await expect(page.locator('.attachments__upload')).toHaveCount(0)
    await expect(page.locator('.step-item__delete')).toHaveCount(0)
    await expect(page.locator('.tag-chip__remove')).toHaveCount(0)
    await expect(page.locator('.task-detail__check--static')).toBeVisible()
    await expect(page.locator('.task-detail__check--static')).toHaveAttribute('role', 'img')
    const editable = await page.locator('.task-detail input:not([type="file"]), .task-detail textarea').count()
    expect(editable).toBe(0)
}

test('viewer 任务详情只读，editor 保持可编辑', async ({ browser }) => {
    const owner = await browser.newContext()
    const viewer = await browser.newContext()
    const editor = await browser.newContext()

    const stamp = Date.now()
    await signUp(owner, `owner-${stamp}@readonly.test`)
    await signUp(viewer, `viewer-${stamp}@readonly.test`)
    await signUp(editor, `editor-${stamp}@readonly.test`)

    const list = await (await owner.request.post('/api/lists', { data: { name: '只读详情' } })).json() as ListSummary
    const task = await (await owner.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '只读任务', notes: '原始备注' } })).json() as TaskSummary
    await share(viewer, owner, list.id, 'viewer')
    await share(editor, owner, list.id, 'editor')

    const viewerPage = await viewer.newPage()
    await viewerPage.setViewportSize({ width: 1440, height: 900 })
    await viewerPage.goto(`/tasks/${task.id}`)
    await viewerPage.waitForLoadState('networkidle')
    await expectReadonly(viewerPage)
    await expect(viewerPage.getByText('原始备注')).toBeVisible()

    // 服务端兜底：viewer 直接写仍 403。
    expect((await viewer.request.put(`/api/tasks/${task.id}`, { data: { title: '篡改' } })).status()).toBe(403)

    const ownerPage = await owner.newPage()
    await ownerPage.setViewportSize({ width: 1440, height: 900 })
    await ownerPage.goto(`/tasks/${task.id}`)
    await ownerPage.waitForLoadState('networkidle')
    await expect(ownerPage.locator('.task-detail__readonly')).toHaveCount(0)
    await expect(ownerPage.locator('.task-detail__title-input')).toBeVisible()

    const embedded = await viewer.newPage()
    await embedded.setViewportSize({ width: 1440, height: 900 })
    await embedded.goto(`/lists/${list.id}`)
    await embedded.waitForLoadState('networkidle')
    await embedded.locator('.task-item').filter({ hasText: '只读任务' }).getByRole('button', { name: '只读任务' }).click()
    await expect(embedded.locator('.task-detail__readonly')).toBeVisible()
    await expect(embedded.locator('.task-detail__title-input')).toHaveCount(0)

    const editorPage = await editor.newPage()
    await editorPage.setViewportSize({ width: 1440, height: 900 })
    await editorPage.goto(`/tasks/${task.id}`)
    await editorPage.waitForLoadState('networkidle')
    await expect(editorPage.locator('.task-detail__readonly')).toHaveCount(0)
    await expect(editorPage.locator('.task-detail__title-input')).toBeVisible()
    await expect(editorPage.getByRole('button', { name: '删除任务' })).toBeVisible()

    const mobileViewer = await viewer.newPage()
    await mobileViewer.setViewportSize({ width: 390, height: 844 })
    await mobileViewer.goto(`/tasks/${task.id}`)
    await mobileViewer.waitForLoadState('networkidle')
    await expectReadonly(mobileViewer)

    for (const context of [owner, viewer, editor]) {
        await context.close()
    }
})
