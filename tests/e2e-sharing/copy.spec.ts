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

test('列表复制：viewer 403、非成员 404、editor 可复制且无写入口差异', async ({ browser }) => {
    const owner = await browser.newContext()
    const viewer = await browser.newContext()
    const editor = await browser.newContext()
    const outsider = await browser.newContext()

    const stamp = Date.now()
    await signUp(owner, `owner-${stamp}@copy.test`)
    await signUp(viewer, `viewer-${stamp}@copy.test`)
    await signUp(editor, `editor-${stamp}@copy.test`)
    await signUp(outsider, `outsider-${stamp}@copy.test`)

    const list = await (await owner.request.post('/api/lists', { data: { name: '复制权限' } })).json() as ListSummary
    await owner.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '模板任务' } })

    const viewerInvite = await (await owner.request.post(`/api/lists/${list.id}/invites`, { data: { role: 'viewer' } })).json() as { code: string }
    const editorInvite = await (await owner.request.post(`/api/lists/${list.id}/invites`, { data: { role: 'editor' } })).json() as { code: string }
    expect((await viewer.request.post('/api/list-invites/redeem', { data: { code: viewerInvite.code } })).ok()).toBeTruthy()
    expect((await editor.request.post('/api/list-invites/redeem', { data: { code: editorInvite.code } })).ok()).toBeTruthy()

    expect((await viewer.request.post(`/api/lists/${list.id}/copy`, { data: { name: 'viewer 副本' } })).status()).toBe(403)
    expect((await outsider.request.post(`/api/lists/${list.id}/copy`, { data: { name: '外部副本' } })).status()).toBe(404)

    const copied = await editor.request.post(`/api/lists/${list.id}/copy`, { data: { name: 'editor 副本' } })
    expect(copied.status()).toBe(201)
    const result = await copied.json() as { list: { id: string, role: string, name: string }, tasks: number }
    expect(result.list.name).toBe('editor 副本')
    expect(result.list.role).toBe('owner')
    expect(result.tasks).toBe(1)

    const viewerPage = await viewer.newPage()
    await viewerPage.goto(`/lists/${list.id}`)
    await viewerPage.waitForLoadState('networkidle')
    await expect(viewerPage.getByRole('button', { name: '复制列表' })).toHaveCount(0)

    for (const context of [owner, viewer, editor, outsider]) {
        await context.close()
    }
})
