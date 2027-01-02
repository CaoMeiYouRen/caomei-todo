import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated } from './hydration'

interface CreatedList {
    id: string
    name: string
}

async function activeSidebarLinks(page: Page, rootSelector = '.app-sidebar') {
    return page.evaluate((selector) => {
        const root = document.querySelector<HTMLElement>(selector)
        if (!root) {
            return []
        }
        return [...root.querySelectorAll<HTMLElement>('a')]
            .filter((link) => link.classList.contains('main-nav__link--active')
                || link.classList.contains('sidebar-list-link--active')
                || link.classList.contains('sidebar-link--active')
                || link.getAttribute('aria-current') === 'page')
            .map((link) => ({
                text: link.textContent?.trim() ?? '',
                href: link.getAttribute('href') ?? '',
                ariaCurrent: link.getAttribute('aria-current'),
            }))
    }, rootSelector)
}

test('侧边栏激活态唯一：任务列表页 / 列表管理页 / 全部任务页 / 设置与个人中心', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `任务 ${suffix}`, icon: '📋' },
        })).json() as CreatedList
        listId = list.id

        await gotoHydrated(page, `/lists/${listId}`)
        const taskActive = await activeSidebarLinks(page)
        expect(taskActive).toHaveLength(1)
        expect(taskActive[0]?.href).toBe(`/lists/${listId}`)
        expect(taskActive[0]?.text).toContain(`任务 ${suffix}`)
        expect(taskActive[0]?.ariaCurrent).toBe('page')
        await expect(page.locator('.main-nav__link--active')).toHaveCount(0)

        await gotoHydrated(page, '/lists')
        const listsActive = await activeSidebarLinks(page)
        expect(listsActive).toHaveLength(1)
        expect(listsActive[0]?.href).toBe('/lists')
        expect(listsActive[0]?.text).toContain('列表管理')
        expect(listsActive[0]?.ariaCurrent).toBe('page')
        await expect(page.locator('.sidebar-list-link--active')).toHaveCount(0)

        await gotoHydrated(page, '/smart/all')
        const allActive = await activeSidebarLinks(page)
        expect(allActive).toHaveLength(1)
        expect(allActive[0]?.href).toBe('/smart/all')
        expect(allActive[0]?.text).toContain('全部任务')
        expect(allActive[0]?.ariaCurrent).toBe('page')
        await expect(page.locator('.main-nav__link--active')).toHaveCount(1)

        await gotoHydrated(page, '/settings')
        const settingsActive = await activeSidebarLinks(page)
        expect(settingsActive).toHaveLength(1)
        expect(settingsActive[0]?.href).toBe('/settings')
        expect(settingsActive[0]?.text).toContain('设置')
        expect(settingsActive[0]?.ariaCurrent).toBe('page')
        await expect(page.locator('.main-nav__link--active')).toHaveCount(0)

        await gotoHydrated(page, '/profile')
        const profileActive = await activeSidebarLinks(page)
        expect(profileActive).toHaveLength(1)
        expect(profileActive[0]?.href).toBe('/profile')
        expect(profileActive[0]?.text).toContain('个人中心')
        expect(profileActive[0]?.ariaCurrent).toBe('page')
        await expect(page.locator('.main-nav__link--active')).toHaveCount(0)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('侧边栏图标统一为线性 SVG，固定图标容器并与文本垂直对齐（桌面与移动抽屉）', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    let groupListId = ''
    let groupId = ''
    try {
        const group = await (await page.request.post('/api/list-groups', {
            data: { name: `分组 ${suffix}` },
        })).json() as { id: string }
        groupId = group.id
        const list = await (await page.request.post('/api/lists', {
            data: { name: `图标对齐 ${suffix}`, icon: '📋' },
        })).json() as CreatedList
        listId = list.id
        const groupList = await (await page.request.post('/api/lists', {
            data: { name: `分组列表 ${suffix}`, icon: '📋', groupId },
        })).json() as CreatedList
        groupListId = groupList.id

        await page.setViewportSize({ width: 1280, height: 900 })
        await gotoHydrated(page, `/lists/${listId}`)
        const metrics = await page.evaluate(() => {
            const rows = [...document.querySelectorAll<HTMLElement>('.app-sidebar .main-nav__link, .app-sidebar .sidebar-list-link, .app-sidebar .sidebar-link')]
            const rowMetrics = rows.map((row) => {
                const icon = row.querySelector<HTMLElement>('.main-nav__icon, .sidebar-list-link__icon, .sidebar-link__icon')
                const svg = icon?.querySelector<SVGElement>('svg')
                const label = row.querySelector<HTMLElement>('.main-nav__label, .sidebar-list-link__name, .sidebar-link__label')
                const rowRect = row.getBoundingClientRect()
                const iconRect = icon?.getBoundingClientRect()
                const labelRect = label?.getBoundingClientRect()
                const style = svg ? getComputedStyle(svg) : null
                return {
                    text: row.textContent?.trim() ?? '',
                    grouped: row.classList.contains('sidebar-list-link--grouped'),
                    height: Number(rowRect.height.toFixed(2)),
                    hasSvg: Boolean(svg),
                    iconText: icon?.textContent?.trim() ?? '',
                    iconWidth: iconRect ? Number(iconRect.width.toFixed(2)) : null,
                    iconHeight: iconRect ? Number(iconRect.height.toFixed(2)) : null,
                    labelLeft: labelRect ? Number(labelRect.left.toFixed(2)) : null,
                    centerDelta: iconRect && labelRect
                        ? Number((((iconRect.top + iconRect.height / 2) - (labelRect.top + labelRect.height / 2))).toFixed(2))
                        : null,
                    strokeWidth: style?.strokeWidth ?? null,
                    fill: style?.fill ?? null,
                }
            })
            const groupName = document.querySelector<HTMLElement>('.app-sidebar .sidebar-lists__group-name')
            const ungroupedRow = rows.find((row) => row.classList.contains('sidebar-list-link') && !row.classList.contains('sidebar-list-link--grouped'))
            const groupedRow = rows.find((row) => row.classList.contains('sidebar-list-link--grouped'))
            const primaryLabel = document.querySelector<HTMLElement>('.app-sidebar .main-nav--primary .main-nav__label')
            const footerLabel = document.querySelector<HTMLElement>('.app-sidebar .sidebar-footer .sidebar-link__label')
            const leftOf = (element: Element | null | undefined): number | null => element
                ? Number(element.getBoundingClientRect().left.toFixed(2))
                : null
            return {
                rows: rowMetrics,
                heights: [...new Set(rowMetrics.map((row) => row.height))],
                groupNameLeft: leftOf(groupName),
                ungroupedNameLeft: leftOf(ungroupedRow?.querySelector('.sidebar-list-link__name')),
                groupedNameLeft: leftOf(groupedRow?.querySelector('.sidebar-list-link__name')),
                primaryLabelLeft: leftOf(primaryLabel),
                footerLabelLeft: leftOf(footerLabel),
            }
        })

        expect(metrics.rows.length).toBeGreaterThanOrEqual(14)
        expect(metrics.heights).toEqual([36])
        expect(metrics.rows.some((row) => row.grouped && row.text?.includes(`分组列表 ${suffix}`))).toBe(true)
        for (const row of metrics.rows) {
            expect(row.hasSvg, row.text).toBe(true)
            expect(row.iconText, row.text).toBe('')
            expect(row.iconWidth, row.text).toBe(20)
            expect(row.iconHeight, row.text).toBe(20)
            expect(row.labelLeft, row.text).not.toBeNull()
            expect(Math.abs(row.centerDelta ?? 0), row.text).toBeLessThanOrEqual(1)
            expect(row.strokeWidth, row.text).toBe('2px')
            expect(row.fill, row.text).toBe('none')
        }
        expect(metrics.groupNameLeft).not.toBeNull()
        expect(Math.abs((metrics.groupNameLeft ?? 0) - (metrics.ungroupedNameLeft ?? 0))).toBeLessThanOrEqual(1)
        expect(metrics.groupedNameLeft).not.toBeNull()
        expect((metrics.groupedNameLeft ?? 0) - (metrics.ungroupedNameLeft ?? 0)).toBe(20)
        expect(metrics.primaryLabelLeft).not.toBeNull()
        expect(Math.abs((metrics.primaryLabelLeft ?? 0) - (metrics.footerLabelLeft ?? 0))).toBeLessThanOrEqual(1)

        // 移动抽屉：44px 行高、20px 图标、唯一 active 与页脚对齐。
        await page.setViewportSize({ width: 390, height: 844 })
        await gotoHydrated(page, `/lists/${listId}`)
        await page.locator('.mobile-menu-button').click()
        const drawer = page.getByRole('dialog')
        await expect(drawer).toBeVisible()
        const drawerMetrics = await page.evaluate(() => {
            const root = document.querySelector<HTMLElement>('[role="dialog"]')
            if (!root) {
                return null
            }
            const rows = [...root.querySelectorAll<HTMLElement>('.main-nav__link, .sidebar-list-link, .sidebar-link')]
            const active = [...root.querySelectorAll<HTMLElement>('a')]
                .filter((link) => link.classList.contains('main-nav__link--active')
                    || link.classList.contains('sidebar-list-link--active')
                    || link.classList.contains('sidebar-link--active')
                    || link.getAttribute('aria-current') === 'page')
                .map((link) => link.getAttribute('href'))
            return {
                heights: [...new Set(rows.map((row) => Number(row.getBoundingClientRect().height.toFixed(2))))],
                iconWidths: [...new Set(rows.map((row) => Number(row.querySelector('.main-nav__icon, .sidebar-list-link__icon, .sidebar-link__icon')?.getBoundingClientRect().width.toFixed(2) ?? 0)))],
                active,
                overflowX: root.scrollWidth - root.clientWidth,
            }
        })
        expect(drawerMetrics).not.toBeNull()
        expect(drawerMetrics?.heights).toEqual([44])
        expect(drawerMetrics?.iconWidths).toEqual([20])
        expect(drawerMetrics?.active).toEqual([`/lists/${listId}`])
        expect(drawerMetrics?.overflowX).toBeLessThanOrEqual(1)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
        if (groupListId) {
            await page.request.delete(`/api/lists/${groupListId}`)
        }
        if (groupId) {
            await page.request.delete(`/api/list-groups/${groupId}`)
        }
    }
})

test('200% 缩放等效窄视口（640 CSS 像素）各页面无横向溢出且激活与创建入口正确', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `缩放列表 ${suffix}` },
        })).json() as CreatedList
        listId = list.id

        await page.setViewportSize({ width: 640, height: 450 })
        const pages: Array<{ path: string, expectedHref: string, expectFabric: boolean }> = [
            { path: `/lists/${listId}`, expectedHref: `/lists/${listId}`, expectFabric: true },
            { path: '/lists', expectedHref: '/lists', expectFabric: false },
            { path: '/smart/all', expectedHref: '/smart/all', expectFabric: false },
            { path: '/settings', expectedHref: '/settings', expectFabric: false },
        ]
        for (const item of pages) {
            await gotoHydrated(page, item.path)
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
            expect(overflow, item.path).toBeLessThanOrEqual(1)
            if (item.expectFabric) {
                await expect(page.locator('.task-create-entry')).toHaveCount(0)
                await expect(page.locator('.task-fab')).toBeVisible()
            }
            await page.locator('.mobile-menu-button').click()
            const drawer = page.getByRole('dialog')
            await expect(drawer).toBeVisible()
            const active = await activeSidebarLinks(page, '[role="dialog"]')
            expect(active, item.path).toHaveLength(1)
            expect(active[0]?.href, item.path).toBe(item.expectedHref)
            expect(active[0]?.ariaCurrent, item.path).toBe('page')
            await drawer.getByRole('button', { name: '关闭' }).click()
            await expect(drawer).toBeHidden()
        }
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
