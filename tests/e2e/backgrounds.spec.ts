import { expect, test, type Page } from '@playwright/test'

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

async function waitForBackground(page: Page, method: 'PUT' | 'POST'): Promise<void> {
    await page.waitForResponse((response) => response.url().includes('/background') && response.request().method() === method)
}

test('列表背景预设、上传与清除', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 背景 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')

        await page.getByRole('button', { name: '背景', exact: true }).click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()

        await Promise.all([
            waitForBackground(page, 'PUT'),
            dialog.getByRole('button', { name: '极光' }).click(),
        ])
        await expect(page.locator('.task-list-header--with-bg')).toBeVisible()
        await expect(page.locator('.task-list-header__bg')).toHaveAttribute('style', /preset-aurora\.svg/)
        // 背景态次级文字必须是白色，不能继承 muted。
        const subtitleColor = await page.locator('.task-list-header__text p').evaluate((element) => getComputedStyle(element).color)
        expect(subtitleColor).toBe('rgb(255, 255, 255)')

        // ≤1023px 导航栏已显示列表名，列表头不再重复 h1。
        await page.setViewportSize({ width: 768, height: 900 })
        await page.reload()
        await expect(page.locator('.task-list-header--with-bg')).toBeVisible()
        await expect(page.locator('.task-list-header h1')).toBeHidden()
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.reload()
        await expect(page.locator('.task-list-header h1')).toBeVisible()

        await page.reload()
        await expect(page.locator('.task-list-header--with-bg')).toBeVisible()

        await page.getByRole('button', { name: '背景', exact: true }).click()
        await expect(dialog).toBeVisible()
        const upload = dialog.locator('input[type="file"]')
        await Promise.all([
            waitForBackground(page, 'POST'),
            upload.setInputFiles({
                name: 'background.png',
                mimeType: 'image/png',
                buffer: Buffer.from(PNG_BASE64, 'base64'),
            }),
        ])
        await expect(page.locator('.task-list-header__bg')).toHaveAttribute('style', new RegExp(`/api/lists/${listId}/background`))
        const image = await page.request.get(`/api/lists/${listId}/background`)
        expect(image.status()).toBe(200)
        expect(image.headers()['content-type']).toContain('image/png')

        // 文件缺失 / 请求失败时回退纯色头部。
        await page.route('**/api/lists/*/background*', (route) => route.abort())
        await page.reload()
        await expect(page.locator('.task-list-header--with-bg')).toHaveCount(0)
        await page.unroute('**/api/lists/*/background*')
        await page.reload()
        await expect(page.locator('.task-list-header--with-bg')).toBeVisible()
        await page.getByRole('button', { name: '背景', exact: true }).click()

        await Promise.all([
            waitForBackground(page, 'PUT'),
            dialog.getByRole('button', { name: '清除背景' }).click(),
        ])
        await expect(page.locator('.task-list-header--with-bg')).toHaveCount(0)

        await page.reload()
        await expect(page.locator('.task-list-header--with-bg')).toHaveCount(0)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('不受支持的文件与超大文件被拒绝', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 背景校验 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        const bad = await page.request.post(`/api/lists/${listId}/background`, {
            multipart: {
                file: { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') },
            },
        })
        expect(bad.status()).toBe(400)

        const oversized = await page.request.post(`/api/lists/${listId}/background`, {
            multipart: {
                file: {
                    name: 'big.png',
                    mimeType: 'image/png',
                    buffer: Buffer.concat([Buffer.from(PNG_BASE64, 'base64'), Buffer.alloc(5 * 1024 * 1024)]),
                },
            },
        })
        expect(oversized.status()).toBe(400)

        const settings = await (await page.request.get(`/api/lists/${listId}`)).json() as { backgroundKey: string | null }
        expect(settings.backgroundKey).toBeNull()
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('上传图片剥离 EXIF 元数据', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 背景元数据 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        // 最小 JPEG：SOI + 带 GPS 字样的 Exif APP1 + SOS + EOI。
        const exifPayload = Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), Buffer.from('GPS 31.2,121.5', 'ascii')])
        const segment = Buffer.alloc(4)
        segment[0] = 0xff
        segment[1] = 0xe1
        segment.writeUInt16BE(exifPayload.length + 2, 2)
        const jpeg = Buffer.concat([
            Buffer.from([0xff, 0xd8]),
            segment,
            exifPayload,
            Buffer.from([0xff, 0xda, 0x00, 0x02]),
            Buffer.from([0xff, 0xd9]),
        ])

        const upload = await page.request.post(`/api/lists/${listId}/background`, {
            multipart: { file: { name: 'background.jpg', mimeType: 'image/jpeg', buffer: jpeg } },
        })
        expect([200, 201]).toContain(upload.status())

        const stored = await page.request.get(`/api/lists/${listId}/background`)
        expect(stored.status()).toBe(200)
        const body = await stored.body()
        expect(body.includes(Buffer.from('Exif\0\0', 'ascii'))).toBe(false)
        expect(body.includes(Buffer.from('GPS 31.2', 'ascii'))).toBe(false)
        expect(body[0]).toBe(0xff)
        expect(body[1]).toBe(0xd8)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
