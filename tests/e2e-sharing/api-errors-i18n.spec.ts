import { expect, test, type BrowserContext } from '@playwright/test'

const PASSWORD = 'sharing-test-password'
const HAN = /[\u4e00-\u9fff]/

async function signUp(context: BrowserContext, email: string): Promise<void> {
    const origin = new URL((await context.request.get('/api/health')).url()).origin
    const response = await context.request.post('/api/auth/sign-up/email', {
        headers: { origin },
        data: { email, password: PASSWORD, name: email.split('@')[0] },
    })
    expect(response.ok(), await response.text()).toBeTruthy()
}

test('en-US API 错误为英文且带稳定 code，zh-CN 行为不变', async ({ browser }) => {
    const en = await browser.newContext()
    await en.addCookies([{ name: 'caomei-todo-locale', value: 'en-US', domain: '127.0.0.1', path: '/' }])
    const zh = await browser.newContext()
    await zh.addCookies([{ name: 'caomei-todo-locale', value: 'zh-CN', domain: '127.0.0.1', path: '/' }])
    const viewer = await browser.newContext()
    await viewer.addCookies([{ name: 'caomei-todo-locale', value: 'en-US', domain: '127.0.0.1', path: '/' }])

    const unauthEn = await (await en.request.get('/api/lists')).json() as { statusMessage: string, data?: { code?: string } }
    expect(unauthEn.statusMessage).toBe('Please sign in')
    expect(unauthEn.statusMessage).not.toMatch(HAN)
    expect(unauthEn.data?.code).toBe('unauthorized')

    const unauthZh = await (await zh.request.get('/api/lists')).json() as { statusMessage: string }
    expect(unauthZh.statusMessage).toBe('请先登录')

    await signUp(en, `owner-${Date.now()}@errors.test`)
    const list = await (await en.request.post('/api/lists', { data: { name: '错误本地化' } })).json() as { id: string }
    const task = await (await en.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '只读任务' } })).json() as { id: string }

    const invite = await (await en.request.post(`/api/lists/${list.id}/invites`, { data: { role: 'viewer' } })).json() as { code: string }
    await signUp(viewer, `viewer-${Date.now()}@errors.test`)
    expect((await viewer.request.post('/api/list-invites/redeem', { data: { code: invite.code } })).ok()).toBeTruthy()

    const forbidden = await viewer.request.put(`/api/tasks/${task.id}`, { data: { title: '越权' } })
    expect(forbidden.status()).toBe(403)
    const forbiddenBody = await forbidden.json() as { statusMessage: string, data?: { code?: string } }
    expect(forbiddenBody.statusMessage).not.toMatch(HAN)
    expect(forbiddenBody.data?.code).toBe('task_forbidden')

    const invalidInvite = await (await en.request.post('/api/list-invites/redeem', { data: { code: 'invalid-code' } })).json() as { statusMessage: string, data?: { code?: string } }
    expect(invalidInvite.statusMessage).not.toMatch(HAN)
    expect(invalidInvite.data?.code).toBe('invite_invalid')

    // better-auth 不经 Nitro error hook，但自身返回英文；这里固定该行为。
    const loginFailed = await en.request.post('/api/auth/sign-in/email', {
        headers: { origin: new URL((await en.request.get('/api/health')).url()).origin },
        data: { email: 'nobody@errors.test', password: 'wrong-password' },
    })
    const loginBody = await loginFailed.json() as { message?: string }
    expect(loginBody.message ?? '').not.toMatch(HAN)

    const notFound = await en.request.put('/api/lists/missing-list', { data: { name: 'x' } })
    expect(notFound.status()).toBe(404)
    const notFoundBody = await notFound.json() as { statusMessage: string, data?: { code?: string } }
    expect(notFoundBody.statusMessage).not.toMatch(HAN)
    expect(notFoundBody.data?.code).toBe('list_not_found')

    for (const context of [en, zh, viewer]) {
        await context.close()
    }
})
