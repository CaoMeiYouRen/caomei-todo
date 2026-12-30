import { expect, test, type Page } from '@playwright/test'

interface TaskItem {
    id: string
    title: string
    status?: string
}

async function setPreferences(page: Page, patch: Record<string, unknown>): Promise<void> {
    const response = await page.request.put('/api/settings/preferences', { data: patch })
    expect(response.ok()).toBe(true)
}

async function resetPreferences(page: Page): Promise<void> {
    await setPreferences(page, {
        completionSound: true,
        addToTop: false,
        confirmDelete: true,
        shortcutsEnabled: true,
        weekStartsOn: 'monday',
        pinImportant: false,
    })
}

async function taskStatus(page: Page, listId: string, taskId: string): Promise<string | undefined> {
    const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskItem[]
    return tasks.find((task) => task.id === taskId)?.status
}

async function chimeCount(page: Page): Promise<number> {
    return await page.evaluate(() => (window as unknown as { __chimeCount?: number }).__chimeCount ?? -1)
}

async function resetChimeCount(page: Page): Promise<void> {
    await page.evaluate(() => {
        (window as unknown as { __chimeCount: number }).__chimeCount = 0
    })
}

test('设置页开关控制完成音，首次手势解锁真实 AudioContext 后完成播放', async ({ page }) => {
    await page.addInitScript(() => {
        const target = window as unknown as {
            __audioLogs: Array<{ event: string, state: string | null, activation: boolean }>
            __oscillatorCount: number
        }
        target.__audioLogs = []
        target.__oscillatorCount = 0
        const Original = window.AudioContext
        class LoggingAudioContext extends Original {
            constructor(...args: ConstructorParameters<typeof AudioContext>) {
                super(...args)
                target.__audioLogs.push({ event: 'construct', state: this.state, activation: Boolean(navigator.userActivation?.isActive) })
                const originalResume = this.resume.bind(this)
                this.resume = () => {
                    target.__audioLogs.push({ event: 'resume-call', state: this.state, activation: Boolean(navigator.userActivation?.isActive) })
                    const promise = originalResume()
                    promise.then(
                        () => target.__audioLogs.push({ event: 'resume-resolved', state: this.state, activation: Boolean(navigator.userActivation?.isActive) }),
                        () => target.__audioLogs.push({ event: 'resume-rejected', state: this.state, activation: Boolean(navigator.userActivation?.isActive) }),
                    )
                    return promise
                }
            }

            override createOscillator(): OscillatorNode {
                target.__oscillatorCount += 1
                target.__audioLogs.push({ event: 'createOscillator', state: this.state, activation: Boolean(navigator.userActivation?.isActive) })
                return super.createOscillator()
            }
        }
        window.AudioContext = LoggingAudioContext as typeof AudioContext
    })

    await setPreferences(page, { completionSound: false })
    const suffix = Date.now().toString(36)
    let listId = ''
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 完成音开关 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const create = async (title: string): Promise<TaskItem> => await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title },
        })).json() as TaskItem
        const first = await create(`开启完成音 ${suffix}`)
        const second = await create(`关闭完成音 ${suffix}`)

        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
        const soundSwitch = page.getByRole('switch', { name: '完成任务播放提示音' })
        await expect(soundSwitch).toHaveAttribute('aria-checked', 'false')
        await Promise.all([
            page.waitForResponse((response) => response.url().includes('/api/settings/preferences') && response.request().method() === 'PUT'),
            soundSwitch.click(),
        ])
        await expect(soundSwitch).toHaveAttribute('aria-checked', 'true')
        await expect.poll(async () => {
            const response = await page.request.get('/api/settings/preferences')
            const body = await response.json() as { settings: { completionSound: boolean } }
            return body.settings.completionSound
        }).toBe(true)

        const sidebarListLink = page.locator(`.app-sidebar a[href="/lists/${listId}"]`)
        await expect(sidebarListLink).toBeVisible()
        await sidebarListLink.click()
        await expect(page).toHaveURL(new RegExp(`/lists/${listId}$`))
        await page.waitForLoadState('networkidle')
        await page.locator('.task-item').filter({ hasText: `开启完成音 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await expect.poll(() => page.evaluate(() => (window as unknown as { __oscillatorCount: number }).__oscillatorCount)).toBe(2)
        await expect.poll(() => taskStatus(page, listId, first.id)).toBe('done')
        const logs = await page.evaluate(() => (window as unknown as { __audioLogs: Array<{ event: string, state: string | null, activation: boolean }> }).__audioLogs)
        expect(logs.some((entry) => entry.event === 'construct')).toBe(true)
        expect(logs.some((entry) => entry.event === 'resume-call' && entry.activation)).toBe(true)
        expect(errors).toEqual([])

        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
        const switchOff = page.getByRole('switch', { name: '完成任务播放提示音' })
        await expect(switchOff).toHaveAttribute('aria-checked', 'true')
        await Promise.all([
            page.waitForResponse((response) => response.url().includes('/api/settings/preferences') && response.request().method() === 'PUT'),
            switchOff.click(),
        ])
        await expect(switchOff).toHaveAttribute('aria-checked', 'false')

        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await page.locator('.task-item').filter({ hasText: `关闭完成音 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await page.waitForTimeout(500)
        expect(await page.evaluate(() => (window as unknown as { __oscillatorCount: number }).__oscillatorCount)).toBe(0)
        await expect.poll(() => taskStatus(page, listId, second.id)).toBe('done')
    } finally {
        await resetPreferences(page)
        if (listId) {
            const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskItem[]
            for (const task of tasks) {
                await page.request.delete(`/api/tasks/${task.id}`)
            }
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('完成音按偏好播放，重复任务推进同样触发', async ({ page }) => {
    await page.addInitScript(() => {
        const target = window as unknown as { __chimeCount: number }
        target.__chimeCount = 0
        const Original = window.AudioContext
        class CountingAudioContext extends Original {
            override createOscillator(): OscillatorNode {
                target.__chimeCount += 1
                return super.createOscillator()
            }
        }
        window.AudioContext = CountingAudioContext as typeof AudioContext
    })

    await resetPreferences(page)
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 完成音 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const create = async (data: Record<string, unknown>): Promise<TaskItem> => await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data,
        })).json() as TaskItem
        const normal = await create({ title: `普通 ${suffix}` })
        await create({
            title: `重复 ${suffix}`,
            rrule: 'FREQ=DAILY',
            rruleDtstart: new Date().toISOString(),
            tz: 'UTC',
        })
        const silent = await create({ title: `静音 ${suffix}` })
        const reduced = await create({ title: `减少动效 ${suffix}` })

        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `普通 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await expect.poll(() => chimeCount(page)).toBe(2)
        await expect.poll(() => taskStatus(page, listId, normal.id)).toBe('done')

        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `重复 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await expect.poll(() => chimeCount(page)).toBe(2)

        // 关闭完成音后不再播放。
        await setPreferences(page, { completionSound: false })
        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `静音 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await page.waitForTimeout(500)
        expect(await chimeCount(page)).toBe(0)
        await expect.poll(() => taskStatus(page, listId, silent.id)).toBe('done')

        // 系统“减少动效”只影响动画，不应静音用户显式开启的完成提示音。
        await setPreferences(page, { completionSound: true })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `减少动效 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await expect.poll(() => chimeCount(page)).toBe(2)
        await expect.poll(() => taskStatus(page, listId, reduced.id)).toBe('done')
    } finally {
        await resetPreferences(page)
        if (listId) {
            const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskItem[]
            for (const task of tasks) {
                await page.request.delete(`/api/tasks/${task.id}`)
            }
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
