import { mkdirSync } from 'node:fs'
import { expect, request as playwrightRequest, test, type BrowserContext } from '@playwright/test'
import { waitForHydration } from '../e2e/hydration'

const PASSWORD = 'sharing-test-password'
const screenshotDir = 'artifacts/ui/2026-12-08-sharing'

interface ListSummary {
    id: string
    name: string
    role: string
    memberCount: number
}

interface TaskDto {
    id: string
    title: string
    status: string
    version: number
}

interface MemberDto {
    userId: string
    email: string | null
    role: string
}

async function signUp(context: BrowserContext, email: string): Promise<void> {
    const response = await context.request.post('/api/auth/sign-up/email', {
        data: { email, password: PASSWORD, name: email.split('@')[0] },
    })
    expect(response.ok(), await response.text()).toBeTruthy()
}

async function expectStatus(response: { status(): number }, status: number): Promise<void> {
    expect(response.status()).toBe(status)
}

async function expectSuccess(response: { status(): number }): Promise<void> {
    expect([200, 201]).toContain(response.status())
}

test('共享列表：成员编辑、viewer 只读、非成员隔离与移除后离线写被拒', async ({ browser }) => {
    mkdirSync(screenshotDir, { recursive: true })
    const owner = await browser.newContext()
    const member = await browser.newContext()
    const outsider = await browser.newContext()

    await signUp(owner, 'owner@sharing.test')
    await signUp(member, 'member@sharing.test')
    await signUp(outsider, 'outsider@sharing.test')

    const list = await (await owner.request.post('/api/lists', { data: { name: '共享验证' } })).json() as ListSummary
    expect(list.id).toBeTruthy()
    const task = await (await owner.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '共享任务' } })).json() as TaskDto

    const uploaded = await owner.request.post(`/api/tasks/${task.id}/attachments`, {
        multipart: {
            file: {
                name: '证明.png',
                mimeType: 'image/png',
                buffer: Buffer.from('attachment-body'),
            },
        },
    })
    expect([200, 201]).toContain(uploaded.status())
    const attachment = await uploaded.json() as { id: string, filename: string, size: number }
    expect(attachment.filename).toBe('证明.png')
    const attachmentList = await (await owner.request.get(`/api/tasks/${task.id}/attachments`)).json() as Array<{ id: string }>
    expect(attachmentList.map((item) => item.id)).toContain(attachment.id)
    const downloaded = await owner.request.get(`/api/tasks/${task.id}/attachments/${attachment.id}`)
    expect(downloaded.status()).toBe(200)
    expect(await downloaded.text()).toBe('attachment-body')
    expect(downloaded.headers()['x-content-type-options']).toBe('nosniff')
    expect(downloaded.headers()['content-disposition']).toContain('attachment')
    await expectStatus(await outsider.request.get(`/api/tasks/${task.id}/attachments/${attachment.id}`), 404)

    const invite = await (await owner.request.post(`/api/lists/${list.id}/invites`, { data: { role: 'editor' } })).json() as { code: string }
    expect(invite.code).toBeTruthy()
    await expectSuccess(await member.request.post('/api/list-invites/redeem', { data: { code: invite.code } }))

    const memberLists = await (await member.request.get('/api/lists')).json() as { lists: ListSummary[] }
    expect(memberLists.lists.map((item) => item.id)).toContain(list.id)

    const memberTask = await member.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '成员新建任务' } })
    await expectSuccess(memberTask)

    await expectStatus(await outsider.request.get(`/api/lists/${list.id}`), 404)
    await expectStatus(await outsider.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '非成员写入' } }), 404)

    const members = await (await owner.request.get(`/api/lists/${list.id}/members`)).json() as MemberDto[]
    const memberRow = members.find((item) => item.email === 'member@sharing.test')
    expect(memberRow?.role).toBe('editor')

    await expectSuccess(await owner.request.put(`/api/lists/${list.id}/members/${memberRow!.userId}`, { data: { role: 'viewer' } }))
    await expectStatus(await member.request.post(`/api/lists/${list.id}/tasks`, { data: { title: 'viewer 越权' } }), 403)
    await expectStatus(await member.request.put(`/api/tasks/${task.id}`, { data: { title: 'viewer 改任务' } }), 403)
    await expectStatus(await member.request.post(`/api/tasks/${task.id}/attachments`, {
        multipart: {
            file: { name: 'viewer.png', mimeType: 'image/png', buffer: Buffer.from('x') },
        },
    }), 403)

    const viewerPage = await member.newPage()
    await viewerPage.setViewportSize({ width: 1440, height: 900 })
    await viewerPage.goto(`/lists/${list.id}`)
    await waitForHydration(viewerPage)
    await viewerPage.getByRole('button', { name: '共享', exact: true }).first().click()
    await expect(viewerPage.getByRole('heading', { name: '最近活动' })).toBeVisible()
    await viewerPage.screenshot({ path: `${screenshotDir}/activity-viewer-1440-light.png` })
    await viewerPage.close()
    expect((await owner.request.get(`/api/lists/${list.id}/activity`, { params: { limit: 2.5 } })).status()).toBe(400)

    await expectSuccess(await owner.request.put(`/api/lists/${list.id}/members/${memberRow!.userId}`, { data: { role: 'editor' } }))

    // 共享指派：成员被指派后出现在“分配给我”，列表详情显示指派选项。
    await expectSuccess(await member.request.put(`/api/tasks/${task.id}/assignee`, { data: { userId: memberRow!.userId } }))
    const assignedPage = await member.newPage()
    await assignedPage.setViewportSize({ width: 1440, height: 900 })
    await assignedPage.goto('/smart/assigned')
    await waitForHydration(assignedPage)
    await expect(assignedPage.getByText('共享任务')).toBeVisible()
    await assignedPage.screenshot({ path: `${screenshotDir}/assigned-1440-light.png` })
    await assignedPage.setViewportSize({ width: 390, height: 844 })
    await assignedPage.screenshot({ path: `${screenshotDir}/assigned-390-light.png` })
    await assignedPage.close()

    const detailPage = await member.newPage()
    await detailPage.setViewportSize({ width: 1440, height: 900 })
    await detailPage.goto(`/lists/${list.id}`)
    await waitForHydration(detailPage)
    await detailPage.getByText('共享任务').click()
    await expect(detailPage.getByText('指派给')).toBeVisible()
    await expect(detailPage.getByText('已指派').first()).toBeVisible()
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    await detailPage.locator('.attachments__input').setInputFiles({ name: '界面证明.png', mimeType: 'image/png', buffer: png })
    await expect(detailPage.getByText('界面证明.png')).toBeVisible()
    await expect(detailPage.locator('.attachments__thumb img').first()).toBeVisible()

    const previewButton = detailPage.getByRole('button', { name: '预览 界面证明.png' })
    await previewButton.click()
    await expect(detailPage.getByRole('dialog').locator('img')).toBeVisible()
    await detailPage.keyboard.press('Escape')
    await expect(detailPage.getByRole('dialog')).toBeHidden()
    await expect(previewButton).toBeFocused()

    const downloadPromise = detailPage.waitForEvent('download')
    await detailPage.getByRole('link', { name: '下载 界面证明.png' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('界面证明.png')

    let uploadRequests = 0
    detailPage.on('request', (request) => {
        if (request.method() === 'POST' && request.url().includes('/attachments')) {
            uploadRequests += 1
        }
    })
    await detailPage.locator('.attachments__input').setInputFiles({
        name: '超大.png',
        mimeType: 'image/png',
        buffer: Buffer.alloc(21 * 1024 * 1024),
    })
    await expect(detailPage.getByText('单个附件不能超过 20MB')).toBeVisible()
    expect(uploadRequests).toBe(0)

    await detailPage.locator('.attachments__input').setInputFiles({
        name: '脚本.html',
        mimeType: 'text/html',
        buffer: Buffer.from('<script>'),
    })
    await expect(detailPage.getByText('不支持的文件类型')).toBeVisible()
    expect(uploadRequests).toBe(1)

    await detailPage.route('**/api/tasks/*/attachments', async (route) => {
        if (route.request().method() === 'POST') {
            await new Promise((resolve) => setTimeout(resolve, 400))
            await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ message: '上传失败' }),
            })
            return
        }
        await route.continue()
    })
    await detailPage.locator('.attachments__input').setInputFiles({ name: '失败.png', mimeType: 'image/png', buffer: png })
    await expect(detailPage.getByText(/正在上传/)).toBeVisible()
    await expect(detailPage.getByText('上传失败', { exact: true })).toBeVisible()
    await detailPage.unroute('**/api/tasks/*/attachments')

    await detailPage.screenshot({ path: `${screenshotDir}/assignee-1440-light.png` })
    await detailPage.close()

    const attachPage = await member.newPage()
    await attachPage.goto(`/tasks/${task.id}`)
    await waitForHydration(attachPage)
    for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900]] as const) {
        await attachPage.setViewportSize({ width, height })
        for (const scheme of ['light', 'dark'] as const) {
            await attachPage.emulateMedia({ colorScheme: scheme })
            await attachPage.getByRole('heading', { name: '附件' }).scrollIntoViewIfNeeded()
            expect(await attachPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
                .toBeLessThanOrEqual(1)
            await attachPage.screenshot({ path: `${screenshotDir}/attachments-${width}-${scheme}.png` })
        }
    }
    await attachPage.setViewportSize({ width: 390, height: 844 })
    await attachPage.emulateMedia({ colorScheme: 'light' })
    await attachPage.locator('.attachments__item').filter({ hasText: '界面证明.png' }).getByRole('button', { name: '删除' }).click()
    await attachPage.getByRole('dialog').getByRole('button', { name: '删除', exact: true }).click()
    await expect(attachPage.getByText('界面证明.png')).toHaveCount(0)
    await expect(attachPage.locator('.attachments__input')).toBeFocused()
    await attachPage.close()

    // 真实离线队列：成员离线改任务 → owner 移除成员 → 恢复在线后推送被拒并提示。
    const memberPage = await member.newPage()
    await memberPage.goto(`/lists/${list.id}`)
    await waitForHydration(memberPage)
    await expect(memberPage.getByText('共享任务')).toBeVisible()
    // 等待首次快照写入 IndexedDB，离线编辑才有本地基线。
    await memberPage.waitForTimeout(3000)
    await member.setOffline(true)
    await memberPage.getByRole('button', { name: '完成任务' }).first().click()
    await memberPage.waitForTimeout(800)
    await expect(memberPage.getByText('本地任务不存在，请刷新后重试')).toHaveCount(0)

    await expectSuccess(await owner.request.delete(`/api/lists/${list.id}/members/${memberRow!.userId}`))
    await member.setOffline(false)

    const banner = memberPage.getByText(/条离线改动被服务器拒绝/)
    await expect(banner).toBeVisible({ timeout: 20_000 })

    // 被拒的 op 已从 outbox 丢弃，本地不再重试。
    const outboxCount = await memberPage.evaluate(async () => {
        const request = indexedDB.open('caomei-todo')
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
        })
        return await new Promise<number>((resolve, reject) => {
            const store = db.transaction('outbox', 'readonly').objectStore('outbox')
            const counted = store.count()
            counted.onsuccess = () => resolve(counted.result)
            counted.onerror = () => reject(counted.error)
        })
    })
    expect(outboxCount).toBe(0)

    for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900]] as const) {
        await memberPage.setViewportSize({ width, height })
        for (const scheme of ['light', 'dark'] as const) {
            await memberPage.emulateMedia({ colorScheme: scheme })
            await memberPage.screenshot({ path: `${screenshotDir}/rejection-${width}-${scheme}.png` })
        }
    }

    // 邀请兑换限流：同一用户 + IP 每分钟 10 次，超限 429 且不消耗邀请码。
    let rateLimited = false
    for (let index = 0; index < 11; index += 1) {
        const response = await member.request.post('/api/list-invites/redeem', { data: { code: `invalid-${index}` } })
        if (response.status() === 429) {
            rateLimited = true
            break
        }
        expect([400, 200]).toContain(response.status())
    }
    expect(rateLimited).toBeTruthy()

    await memberPage.getByRole('button', { name: '知道了' }).click()
    await expect(banner).toHaveCount(0)

    // 共享面板：桌面与移动端各一张。
    const ownerPage = await owner.newPage()
    await ownerPage.setViewportSize({ width: 1440, height: 900 })
    await ownerPage.goto(`/lists/${list.id}`)
    await waitForHydration(ownerPage)
    await ownerPage.getByRole('button', { name: '共享', exact: true }).first().click()
    await expect(ownerPage.getByRole('dialog').getByRole('heading', { name: '成员' })).toBeVisible()
    await expect(ownerPage.getByRole('heading', { name: '最近活动' })).toBeVisible()
    await expect(ownerPage.getByText('创建了任务').first()).toBeVisible()
    await ownerPage.screenshot({ path: `${screenshotDir}/share-dialog-1440-light.png` })
    await ownerPage.emulateMedia({ colorScheme: 'dark' })
    await ownerPage.screenshot({ path: `${screenshotDir}/share-dialog-1440-dark.png` })

    await ownerPage.setViewportSize({ width: 390, height: 844 })
    await ownerPage.emulateMedia({ colorScheme: 'light' })
    await ownerPage.screenshot({ path: `${screenshotDir}/share-dialog-390-light.png` })

    await ownerPage.setViewportSize({ width: 1440, height: 900 })
    await ownerPage.goto('/settings')
    await waitForHydration(ownerPage)
    await ownerPage.waitForLoadState('networkidle')
    await ownerPage.getByText('简体中文', { exact: true }).click()
    await ownerPage.getByRole('option', { name: 'English' }).click()
    await expect(ownerPage.locator('html')).toHaveAttribute('lang', 'en-US')
    await expect(ownerPage.getByText('Data export, import and account.')).toBeVisible()
    await expect(ownerPage.getByRole('link', { name: 'My Day' }).first()).toBeVisible()
    await expect(ownerPage.getByText('System', { exact: true })).toBeVisible()
    await expect(ownerPage).toHaveTitle('Settings · caomei-todo')
    const englishSsr = await owner.request.get('/settings')
    const englishSettings = await englishSsr.text()
    expect(englishSettings).toContain('lang="en-US"')
    expect(englishSettings).toContain('<title>Settings · caomei-todo</title>')
    const englishSmart = await (await owner.request.get('/smart/important')).text()
    expect(englishSmart).toContain('<title>Important · caomei-todo</title>')
    for (const [path, title] of [['/ai/review', 'AI review'], ['/styleguide', 'Style guide']] as const) {
        const html = await (await owner.request.get(path)).text()
        expect(html).toContain('lang="en-US"')
        expect(html).toContain(`<title>${title} · caomei-todo</title>`)
    }
    const anonymous = await playwrightRequest.newContext({
        baseURL: 'http://127.0.0.1:3000',
        extraHTTPHeaders: { cookie: 'caomei-todo-locale=en-US' },
    })
    try {
        for (const [path, title] of [['/login', 'Login'], ['/register', 'Register'], ['/offline', 'Offline']] as const) {
            const html = await (await anonymous.get(path)).text()
            expect(html).toContain('lang="en-US"')
            expect(html).toContain(`<title>${title} · caomei-todo</title>`)
        }
    } finally {
        await anonymous.dispose()
    }
    await ownerPage.goto('/smart/important')
    await waitForHydration(ownerPage)
    await expect(ownerPage).toHaveTitle('Important · caomei-todo')
    await ownerPage.goto('/settings')
    await waitForHydration(ownerPage)
    await ownerPage.reload()
    await expect(ownerPage.getByText('Data export, import and account.')).toBeVisible()
    await expect(ownerPage.locator('html')).toHaveAttribute('lang', 'en-US')
    await ownerPage.getByText('English', { exact: true }).click()
    await ownerPage.getByRole('option', { name: '简体中文' }).click()
    await expect(ownerPage.getByText('数据导出、导入与账户信息。')).toBeVisible()
    await expect(ownerPage.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expect(ownerPage).toHaveTitle('设置 · caomei-todo')
    const notifyLabel = ownerPage.getByText('共享列表变更通知（5 分钟聚合，不含任务正文）')
    const notifyControl = ownerPage.locator('label.settings-switch')
        .filter({ hasText: '共享列表变更通知' })
        .locator('button, input')
        .first()
    const preferenceBefore = await (await owner.request.get('/api/settings/share-notifications')).json() as { enabled: boolean }
    await notifyLabel.scrollIntoViewIfNeeded()
    await notifyControl.click()
    await expect.poll(async () => {
        const current = await (await owner.request.get('/api/settings/share-notifications')).json() as { enabled: boolean }
        return current.enabled
    }).toBe(!preferenceBefore.enabled)
    await ownerPage.waitForTimeout(400)
    await notifyControl.click()
    await expect.poll(async () => {
        const current = await (await owner.request.get('/api/settings/share-notifications')).json() as { enabled: boolean }
        return current.enabled
    }).toBe(preferenceBefore.enabled)

    for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900]] as const) {
        await ownerPage.setViewportSize({ width, height })
        for (const scheme of ['light', 'dark'] as const) {
            await ownerPage.emulateMedia({ colorScheme: scheme })
            await notifyLabel.scrollIntoViewIfNeeded()
            await ownerPage.screenshot({ path: `${screenshotDir}/settings-share-notify-${width}-${scheme}.png` })
        }
    }

    await expectSuccess(await owner.request.delete(`/api/tasks/${task.id}/attachments/${attachment.id}`))
    await expectStatus(await owner.request.get(`/api/tasks/${task.id}/attachments/${attachment.id}`), 404)

    await Promise.all([owner.close(), member.close(), outsider.close()])
})
