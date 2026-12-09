import { expect, test, type BrowserContext } from '@playwright/test'

const PASSWORD = 'sharing-test-password'

interface ListSummary {
    id: string
}

async function signUp(context: BrowserContext, email: string): Promise<void> {
    const response = await context.request.post('/api/auth/sign-up/email', {
        data: { email, password: PASSWORD, name: email.split('@')[0] },
    })
    expect(response.ok(), await response.text()).toBeTruthy()
}

test('列表背景：viewer 只读、非成员 404、界面无写入口', async ({ browser }) => {
    const owner = await browser.newContext()
    const viewer = await browser.newContext()
    const outsider = await browser.newContext()

    await signUp(owner, `owner-${Date.now()}@background.test`)
    await signUp(viewer, `viewer-${Date.now()}@background.test`)
    await signUp(outsider, `outsider-${Date.now()}@background.test`)

    const list = await (await owner.request.post('/api/lists', { data: { name: '背景权限' } })).json() as ListSummary
    const invite = await (await owner.request.post(`/api/lists/${list.id}/invites`, { data: { role: 'viewer' } })).json() as { code: string }
    expect((await viewer.request.post('/api/list-invites/redeem', { data: { code: invite.code } })).ok()).toBeTruthy()

    // viewer 不能写入。
    expect((await viewer.request.put(`/api/lists/${list.id}/background`, { data: { key: 'preset:aurora' } })).status()).toBe(403)
    const upload = await viewer.request.post(`/api/lists/${list.id}/background`, {
        multipart: {
            file: {
                name: 'background.png',
                mimeType: 'image/png',
                buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
            },
        },
    })
    expect(upload.status()).toBe(403)

    // 非成员看不到。
    expect((await outsider.request.get(`/api/lists/${list.id}/background`)).status()).toBe(404)
    expect((await outsider.request.put(`/api/lists/${list.id}/background`, { data: { key: 'preset:aurora' } })).status()).toBe(404)

    // owner 设置预设后 viewer 可读取列表，但界面没有「背景」写入口。
    expect((await owner.request.put(`/api/lists/${list.id}/background`, { data: { key: 'preset:aurora' } })).ok()).toBeTruthy()
    const viewerPage = await viewer.newPage()
    await viewerPage.goto(`/lists/${list.id}`)
    await viewerPage.waitForLoadState('networkidle')
    await expect(viewerPage.locator('.task-list-header--with-bg')).toBeVisible()
    await expect(viewerPage.getByRole('button', { name: '背景', exact: true })).toHaveCount(0)

    await owner.close()
    await viewer.close()
    await outsider.close()
})
