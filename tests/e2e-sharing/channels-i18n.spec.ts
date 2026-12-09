import { expect, test } from '@playwright/test'

const PASSWORD = 'sharing-test-password'
const HAN = /[\u4e00-\u9fff]/

test('en-US 下 18 类通道表单无中文且可渲染', async ({ browser }) => {
    test.setTimeout(180_000)
    const context = await browser.newContext()
    await context.addCookies([{ name: 'caomei-todo-locale', value: 'en-US', domain: '127.0.0.1', path: '/' }])
    const health = await context.request.get('/api/health')
    const origin = new URL(health.url()).origin
    const signup = await context.request.post('/api/auth/sign-up/email', {
        headers: { origin },
        data: { email: `channels-${Date.now()}@i18n.test`, password: PASSWORD, name: 'channels' },
    })
    expect(signup.ok(), await signup.text()).toBeTruthy()

    const page = await context.newPage()
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await page.goto('/settings')
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible()

    const form = page.locator('.notify-form')
    const trigger = form.getByRole('combobox').first()
    for (let index = 0; index < 18; index += 1) {
        await trigger.click()
        await page.locator('[role="listbox"]:visible').getByRole('option').nth(index).click()
        await page.waitForTimeout(120)
        const text = await form.innerText()
        expect(HAN.test(text), `channel #${index}: ${text}`).toBe(false)
    }

    // 企业微信应用带 @all 占位符，验证转义后仍可渲染。
    await trigger.click()
    await page.locator('[role="listbox"]:visible').getByRole('option').nth(2).click()
    await expect(form.getByPlaceholder('@all or a member account')).toBeVisible()
    expect(pageErrors).toEqual([])

    // 校验错误在 en 下不出现中文。
    await form.getByRole('button', { name: 'Add channel' }).click()
    await expect(form.locator('[role="alert"]')).toBeVisible()
    expect(HAN.test(await form.locator('[role="alert"]').innerText())).toBe(false)

    await context.close()
})
