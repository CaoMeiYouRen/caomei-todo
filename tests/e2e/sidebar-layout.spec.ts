import { expect, test, type Page } from '@playwright/test'

interface CreatedList {
    id: string
    name: string
    groupId: string | null
}

interface SeedState {
    groupIds: string[]
    listIds: string[]
    longListId: string
    longListName: string
}

async function seedSidebarFixtures(page: Page, suffix: string): Promise<SeedState> {
    const groupA = await (await page.request.post('/api/list-groups', {
        data: { name: `工作项目与季度计划 ${suffix}` },
    })).json() as { id: string }
    const groupB = await (await page.request.post('/api/list-groups', {
        data: { name: `生活与长期目标 ${suffix}` },
    })).json() as { id: string }

    const longName = `这是一个非常非常长的列表名称用于检查侧栏截断与计数徽标不被挤压 ${suffix}`
    const definitions: Array<{ name: string, icon: string, groupId: string | null }> = [
        { name: `任务 ${suffix}`, icon: '📋', groupId: null },
        { name: `任务（3）${suffix}`, icon: '📋', groupId: null },
        { name: `临时任务（1）${suffix}`, icon: '⚡', groupId: null },
        { name: longName, icon: '📚', groupId: null },
        { name: `A very long English list name to verify sidebar truncation and count badges ${suffix}`, icon: '🌍', groupId: null },
        { name: `产品设计评审与跨团队同步 ${suffix}`, icon: '🎨', groupId: groupA.id },
        { name: `前端重构与组件库升级 ${suffix}`, icon: '🛠️', groupId: groupA.id },
        { name: `后端性能与数据库优化 ${suffix}`, icon: '🗄️', groupId: groupA.id },
        { name: `用户调研与反馈整理 ${suffix}`, icon: '🔍', groupId: groupA.id },
        { name: `市场营销与内容排期 ${suffix}`, icon: '📣', groupId: groupA.id },
        { name: `国际化与本地化检查 ${suffix}`, icon: '🌐', groupId: groupA.id },
        { name: `发布计划与上线清单 ${suffix}`, icon: '🚀', groupId: groupA.id },
        { name: `技术债务清理 ${suffix}`, icon: '🧹', groupId: groupA.id },
        { name: `周一至周五每日站会记录 ${suffix}`, icon: '🗓️', groupId: groupB.id },
        { name: `阅读与学习计划 ${suffix}`, icon: '📖', groupId: groupB.id },
        { name: `健康与运动习惯 ${suffix}`, icon: '🏃', groupId: groupB.id },
        { name: `家庭采购与生活琐事 ${suffix}`, icon: '🛒', groupId: groupB.id },
        { name: `旅行准备与行程 ${suffix}`, icon: '✈️', groupId: groupB.id },
        { name: `财务预算与账单 ${suffix}`, icon: '💰', groupId: groupB.id },
        { name: `📌 收藏的重点任务 ${suffix}`, icon: '⭐', groupId: null },
        { name: `共享协作清单（多人编辑）${suffix}`, icon: '👥', groupId: null },
        { name: `季度目标与关键结果 ${suffix}`, icon: '🎯', groupId: null },
        { name: `稍后处理与想法收集箱 ${suffix}`, icon: '💡', groupId: null },
        { name: `归档前的历史项目 ${suffix}`, icon: '📦', groupId: null },
    ]

    const lists: CreatedList[] = []
    for (const definition of definitions) {
        const list = await (await page.request.post('/api/lists', {
            data: definition,
        })).json() as CreatedList
        lists.push(list)
    }

    // 构造 3 位数、2 位数与个位数计数徽标，覆盖长名称 + 多计数并存的场景。
    const addTasks = async (listId: string, count: number, prefix: string): Promise<void> => {
        const batchSize = 25
        for (let start = 0; start < count; start += batchSize) {
            const requests = []
            for (let index = start; index < Math.min(start + batchSize, count); index += 1) {
                requests.push(page.request.post(`/api/lists/${listId}/tasks`, {
                    data: { title: `${prefix} ${index + 1}` },
                }))
            }
            const responses = await Promise.all(requests)
            for (const response of responses) {
                expect(response.ok()).toBe(true)
            }
        }
    }
    await addTasks(lists[0]!.id, 105, '任务项')
    await addTasks(lists[1]!.id, 12, '任务项')
    await addTasks(lists[2]!.id, 7, '任务项')
    await addTasks(lists[3]!.id, 4, '长名称列表任务')
    await addTasks(lists[5]!.id, 3, '分组任务')

    return {
        groupIds: [groupA.id, groupB.id],
        listIds: lists.map((list) => list.id),
        longListId: lists[3]!.id,
        longListName: longName,
    }
}

async function cleanupSidebarFixtures(page: Page, state: SeedState): Promise<void> {
    for (const listId of state.listIds) {
        await page.request.delete(`/api/lists/${listId}`).catch(() => undefined)
    }
    for (const groupId of state.groupIds) {
        await page.request.delete(`/api/list-groups/${groupId}`).catch(() => undefined)
    }
}

async function applyTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
    await page.addInitScript((value) => {
        try {
            localStorage.setItem('caomei-todo-theme', value)
        } catch {
            // 忽略受限存储环境
        }
    }, theme)
}

async function collectSidebarMetrics(page: Page, expectedLongName: string) {
    return page.evaluate((expectedName) => {
        const sidebar = document.querySelector<HTMLElement>('.app-sidebar')
        const scroll = document.querySelector<HTMLElement>('.sidebar-scroll')
        const lists = document.querySelector<HTMLElement>('.sidebar-lists')
        const footer = document.querySelector<HTMLElement>('.sidebar-footer')
        if (!sidebar || !scroll || !lists || !footer) {
            throw new Error('侧栏关键区域缺失')
        }
        const scrollRect = scroll.getBoundingClientRect()
        const footerRect = footer.getBoundingClientRect()
        const links = [...document.querySelectorAll<HTMLElement>('.app-sidebar .sidebar-lists .sidebar-list-link')]
        const visibleLinks = links.filter((link) => {
            const rect = link.getBoundingClientRect()
            return rect.top >= scrollRect.top - 1 && rect.bottom <= scrollRect.bottom + 1
        })
        const order = [...document.querySelectorAll<HTMLElement>('.app-sidebar .main-nav, .app-sidebar .sidebar-lists, .app-sidebar .sidebar-footer')]
            .map((element) => element.className)
        const primaryLinks = [...document.querySelectorAll<HTMLElement>('.app-sidebar .main-nav--primary .main-nav__link')]
        const secondaryLinks = [...document.querySelectorAll<HTMLElement>('.app-sidebar .main-nav--secondary .main-nav__link')]
        const footerLinks = [...footer.querySelectorAll<HTMLElement>('.sidebar-link')]
        const longLink = [...links].find((link) => link.getAttribute('title') === expectedName)
        const longNameElement = longLink?.querySelector<HTMLElement>('.sidebar-list-link__name')
        const longCount = longLink?.querySelector<HTMLElement>('.sidebar-list-link__count')
        const longLinkRect = longLink?.getBoundingClientRect()
        const longCountRect = longCount?.getBoundingClientRect()
        return {
            theme: document.documentElement.dataset.theme,
            viewport: { width: innerWidth, height: innerHeight },
            sidebar: {
                width: sidebar.getBoundingClientRect().width,
                height: sidebar.getBoundingClientRect().height,
                overflowX: sidebar.scrollWidth - sidebar.clientWidth,
            },
            scroll: {
                height: scroll.clientHeight,
                scrollHeight: scroll.scrollHeight,
                overflowX: scroll.scrollWidth - scroll.clientWidth,
                bottom: scrollRect.bottom,
            },
            listsTop: lists.getBoundingClientRect().top,
            footer: {
                top: footerRect.top,
                bottom: footerRect.bottom,
                visible: footerRect.top < innerHeight && footerRect.bottom <= innerHeight + 1,
                linkCount: footerLinks.length,
            },
            order,
            primaryCount: primaryLinks.length,
            secondaryCount: secondaryLinks.length,
            primaryLabels: primaryLinks.map((link) => link.textContent?.trim() ?? ''),
            secondaryLabels: secondaryLinks.map((link) => link.textContent?.trim() ?? ''),
            footerLabels: footerLinks.map((link) => link.textContent?.trim() ?? ''),
            linkCount: links.length,
            visibleCount: visibleLinks.length,
            visibleNames: visibleLinks.map((link) => link.querySelector('.sidebar-list-link__name')?.textContent?.trim() ?? ''),
            longName: longNameElement && longCount && longLinkRect && longCountRect
                ? {
                    title: longLink?.getAttribute('title'),
                    clientWidth: longNameElement.clientWidth,
                    scrollWidth: longNameElement.scrollWidth,
                    truncated: longNameElement.scrollWidth > longNameElement.clientWidth,
                    countText: longCount.textContent?.trim(),
                    countInsideRow: longCountRect.right <= longLinkRect.right + 1 && longCountRect.left >= longLinkRect.left - 1,
                    countWidth: longCountRect.width,
                    countHeight: longCountRect.height,
                }
                : null,
            createButton: (() => {
                const button = document.querySelector<HTMLElement>('.app-sidebar .sidebar-lists__create')
                if (!button) {
                    return null
                }
                const rect = button.getBoundingClientRect()
                return {
                    width: rect.width,
                    height: rect.height,
                    text: button.textContent?.trim(),
                }
            })(),
            rowHeights: {
                list: links[0]?.getBoundingClientRect().height ?? 0,
                primary: primaryLinks[0]?.getBoundingClientRect().height ?? 0,
                footer: footerLinks[0]?.getBoundingClientRect().height ?? 0,
            },
            rowOverflow: links.map((link) => link.scrollWidth - link.clientWidth).filter((value) => value > 1),
            horizontalOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
    }, expectedLongName)
}

test('桌面侧栏：我的列表优先获得高度，20+ 列表与长名称可读且页脚固定', async ({ page }) => {
    test.setTimeout(120_000)
    const suffix = Date.now().toString(36)
    let state: SeedState | null = null
    const errors: string[] = []
    page.on('console', (message) => {
        if (message.type() === 'error') {
            errors.push(message.text())
        }
    })
    page.on('pageerror', (error) => errors.push(error.message))

    try {
        state = await seedSidebarFixtures(page, suffix)
        const viewports = [
            { width: 1440, height: 900, minVisible: 9 },
            { width: 1366, height: 768, minVisible: 6 },
            { width: 1280, height: 720, minVisible: 5 },
        ]
        for (const theme of ['light', 'dark'] as const) {
            await applyTheme(page, theme)
            for (const viewport of viewports) {
                await page.setViewportSize({ width: viewport.width, height: viewport.height })
                await page.goto('/lists')
                await page.waitForLoadState('networkidle')
                await page.waitForTimeout(250)
                const metrics = await collectSidebarMetrics(page, state.longListName)

                expect(metrics.theme, `${viewport.width} ${theme} 主题`).toBe(theme)
                expect(metrics.visibleCount, `${viewport.width} ${theme} 首屏可见列表`).toBeGreaterThanOrEqual(viewport.minVisible)
                expect(metrics.linkCount, '20+ 列表全部进入 DOM').toBeGreaterThanOrEqual(24)
                expect(metrics.scroll.scrollHeight).toBeGreaterThan(metrics.scroll.height)
                expect(metrics.scroll.overflowX, '侧栏滚动区横向溢出').toBeLessThanOrEqual(1)
                expect(metrics.sidebar.overflowX, '侧栏横向溢出').toBeLessThanOrEqual(1)
                expect(metrics.horizontalOverflow, '页面横向溢出').toBeLessThanOrEqual(1)
                expect(metrics.rowOverflow, '列表行横向溢出').toEqual([])
                expect(metrics.scroll.bottom).toBeLessThanOrEqual(metrics.footer.top + 1)
                expect(metrics.footer.visible, '个人中心与设置固定在底部可见').toBe(true)
                expect(metrics.footer.linkCount).toBe(2)
                expect(metrics.order).toEqual([
                    'main-nav main-nav--primary',
                    'sidebar-lists app-sidebar-lists',
                    'main-nav main-nav--secondary',
                    'sidebar-footer',
                ])
                expect(metrics.primaryCount).toBe(6)
                expect(metrics.secondaryCount).toBe(5)
                expect(metrics.secondaryLabels.join(' ')).toContain('日历')
                expect(metrics.secondaryLabels.join(' ')).toContain('AI 验收')
                expect(metrics.secondaryLabels.join(' ')).toContain('列表管理')
                expect(metrics.secondaryLabels.join(' ')).toContain('搜索')
                expect(metrics.secondaryLabels.join(' ')).toContain('回收站')
                expect(metrics.footerLabels.join(' ')).toContain('个人中心')
                expect(metrics.footerLabels.join(' ')).toContain('设置')
                expect(metrics.longName?.title).toBe(state.longListName)
                expect(metrics.longName?.truncated).toBe(true)
                expect(metrics.longName?.countText).toBe('4')
                expect(metrics.longName?.countInsideRow).toBe(true)
                expect(metrics.longName?.countHeight).toBeGreaterThanOrEqual(18)
                expect(metrics.createButton?.text).toContain('新建列表')
                expect(metrics.createButton?.height).toBeGreaterThanOrEqual(24)

                // 滚动区可把最后一条列表滚入视口，底部工具导航与新建列表入口同样可到达。
                const lastListLink = page.locator('.app-sidebar .sidebar-lists .sidebar-list-link').last()
                await lastListLink.scrollIntoViewIfNeeded()
                const lastLinkVisible = await page.evaluate(() => {
                    const scroll = document.querySelector<HTMLElement>('.sidebar-scroll')!
                    const rect = scroll.getBoundingClientRect()
                    const lastLink = [...document.querySelectorAll<HTMLElement>('.sidebar-lists .sidebar-list-link')].at(-1)!.getBoundingClientRect()
                    return lastLink.bottom <= rect.bottom + 2 && lastLink.top >= rect.top - 2
                })
                expect(lastLinkVisible, '最后一条列表可滚动到达').toBe(true)
                await page.locator('.sidebar-scroll').evaluate((element) => {
                    element.scrollTop = element.scrollHeight
                })
                await page.waitForTimeout(150)
                const scrolled = await page.evaluate(() => {
                    const scroll = document.querySelector<HTMLElement>('.sidebar-scroll')!
                    const rect = scroll.getBoundingClientRect()
                    const secondary = document.querySelector<HTMLElement>('.main-nav--secondary')!.getBoundingClientRect()
                    const create = document.querySelector<HTMLElement>('.sidebar-lists__create')!.getBoundingClientRect()
                    const footer = document.querySelector<HTMLElement>('.sidebar-footer')!.getBoundingClientRect()
                    return {
                        secondaryVisible: secondary.bottom <= rect.bottom + 2 && secondary.top >= rect.top - 2,
                        createVisible: create.bottom <= rect.bottom + 2 && create.top >= rect.top - 2,
                        footerStillVisible: footer.top < innerHeight && footer.bottom <= innerHeight + 1,
                    }
                })
                expect(scrolled.secondaryVisible, '工具导航可滚动到达').toBe(true)
                expect(scrolled.createVisible, '新建列表入口可滚动到达').toBe(true)
                expect(scrolled.footerStillVisible, '滚动后页脚仍固定可见').toBe(true)
            }
        }

        // 分组行 hover 时计数徽标切换背景，保持药丸轮廓可辨。
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto('/lists')
        await page.waitForLoadState('networkidle')
        const groupWithCount = page.locator('.app-sidebar .sidebar-lists__group:has(.sidebar-lists__count)').first()
        await groupWithCount.hover()
        await page.waitForTimeout(100)
        const groupHover = await groupWithCount.evaluate((element) => {
            const count = element.querySelector('.sidebar-lists__count')
            return {
                groupBackground: getComputedStyle(element).backgroundColor,
                countBackground: count ? getComputedStyle(count).backgroundColor : null,
            }
        })
        expect(groupHover.countBackground).not.toBeNull()
        expect(groupHover.countBackground).not.toBe(groupHover.groupBackground)

        // 键盘焦点轮廓与当前列表的 aria-current / active 状态。
        await page.keyboard.press('Tab')
        for (const selector of [
            '.app-sidebar .main-nav--primary .main-nav__link',
            '.app-sidebar .sidebar-list-link',
            '.app-sidebar .sidebar-lists__create',
            '.app-sidebar .main-nav--secondary .main-nav__link',
            '.app-sidebar .sidebar-footer .sidebar-link',
        ]) {
            const ring = await page.locator(selector).first().evaluate((element) => {
                ;(element as HTMLElement).focus()
                const style = getComputedStyle(element)
                return {
                    focused: document.activeElement === element,
                    focusVisible: element.matches(':focus-visible'),
                    outlineStyle: style.outlineStyle,
                    outlineWidth: style.outlineWidth,
                }
            })
            expect(ring, selector).toMatchObject({
                focused: true,
                focusVisible: true,
                outlineStyle: 'solid',
                outlineWidth: '2px',
            })
        }
        const activeListId = state.longListId
        await page.locator(`.app-sidebar a[href="/lists/${activeListId}"]`).click()
        await page.waitForLoadState('networkidle')
        const activeLink = page.locator('.app-sidebar .sidebar-list-link--active')
        await expect(activeLink).toHaveAttribute('aria-current', 'page')
        await expect(activeLink).toHaveAttribute('title', state.longListName)

        // 新建列表入口位置与对话框联动。
        await page.goto('/lists')
        await page.waitForLoadState('networkidle')
        const createButton = page.locator('.app-sidebar .sidebar-lists__create')
        await createButton.click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText('新建列表')
        await page.keyboard.press('Escape')
        await expect(dialog).toBeHidden()
        expect(errors).toEqual([])
    } finally {
        if (state) {
            await cleanupSidebarFixtures(page, state)
        }
    }
})

test('移动抽屉：列表项保持 44px 触摸高度、长名称截断与页脚可见', async ({ page }) => {
    test.setTimeout(120_000)
    const suffix = `${Date.now().toString(36)}m`
    let state: SeedState | null = null
    const errors: string[] = []
    page.on('console', (message) => {
        if (message.type() === 'error') {
            errors.push(message.text())
        }
    })
    page.on('pageerror', (error) => errors.push(error.message))

    try {
        state = await seedSidebarFixtures(page, suffix)
        for (const theme of ['light', 'dark'] as const) {
            await applyTheme(page, theme)
            await page.setViewportSize({ width: 390, height: 844 })
            await page.goto('/')
            await page.waitForLoadState('networkidle')
            const menu = page.locator('.mobile-menu-button')
            const menuBox = await menu.boundingBox()
            expect(menuBox?.width).toBeGreaterThanOrEqual(44)
            expect(menuBox?.height).toBeGreaterThanOrEqual(44)
            await menu.click()
            const dialog = page.getByRole('dialog')
            await expect(dialog).toBeVisible()
            await page.waitForTimeout(300)

            const metrics = await page.evaluate((expectedLongName) => {
                const drawer = document.querySelector<HTMLElement>('[role="dialog"]')!
                const body = drawer.querySelector<HTMLElement>('.caomei-drawer__body')!
                const footer = drawer.querySelector<HTMLElement>('.drawer-footer')!
                const bodyRect = body.getBoundingClientRect()
                const footerRect = footer.getBoundingClientRect()
                const links = [...drawer.querySelectorAll<HTMLElement>('.drawer-lists .sidebar-list-link')]
                const visible = links.filter((link) => {
                    const rect = link.getBoundingClientRect()
                    return rect.top >= bodyRect.top - 1 && rect.bottom <= bodyRect.bottom + 1
                })
                const order = [...drawer.querySelectorAll<HTMLElement>('.main-nav, .sidebar-lists, .drawer-footer')].map((element) => element.className)
                const longLink = links.find((link) => link.getAttribute('title') === expectedLongName)
                const longName = longLink?.querySelector<HTMLElement>('.sidebar-list-link__name')
                const longCount = longLink?.querySelector<HTMLElement>('.sidebar-list-link__count')
                const longRect = longLink?.getBoundingClientRect()
                const countRect = longCount?.getBoundingClientRect()
                const create = drawer.querySelector<HTMLElement>('.sidebar-lists__create')
                return {
                    theme: document.documentElement.dataset.theme,
                    order,
                    linkCount: links.length,
                    visibleCount: visible.length,
                    rowHeight: links[0]?.getBoundingClientRect().height ?? 0,
                    createHeight: create?.getBoundingClientRect().height ?? 0,
                    createText: create?.textContent?.trim(),
                    footerVisible: footerRect.top < innerHeight && footerRect.bottom <= innerHeight + 1,
                    footerBottom: footerRect.bottom,
                    bodyBottom: bodyRect.bottom,
                    footerLabels: [...footer.querySelectorAll<HTMLElement>('.sidebar-link')].map((link) => link.textContent?.trim() ?? ''),
                    bodyOverflowX: body.scrollWidth - body.clientWidth,
                    pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    longName: longName && longCount && longRect && countRect
                        ? {
                            truncated: longName.scrollWidth > longName.clientWidth,
                            title: longLink?.getAttribute('title'),
                            countText: longCount.textContent?.trim(),
                            countInsideRow: countRect.right <= longRect.right + 1,
                        }
                        : null,
                }
            }, state.longListName)

            expect(metrics.theme).toBe(theme)
            expect(metrics.order).toEqual([
                'main-nav main-nav--primary',
                'sidebar-lists drawer-lists',
                'main-nav main-nav--secondary',
                'drawer-footer',
            ])
            expect(metrics.linkCount).toBeGreaterThanOrEqual(24)
            expect(metrics.visibleCount).toBeGreaterThanOrEqual(4)
            expect(metrics.rowHeight).toBeGreaterThanOrEqual(44)
            expect(metrics.createHeight).toBeGreaterThanOrEqual(44)
            expect(metrics.createText).toContain('新建列表')
            expect(metrics.footerVisible, '抽屉页脚在视口底部可见').toBe(true)
            expect(metrics.footerBottom).toBeLessThanOrEqual(metrics.bodyBottom + 1)
            expect(metrics.footerLabels.join(' ')).toContain('个人中心')
            expect(metrics.footerLabels.join(' ')).toContain('设置')
            expect(metrics.bodyOverflowX).toBeLessThanOrEqual(1)
            expect(metrics.pageOverflowX).toBeLessThanOrEqual(1)
            expect(metrics.longName?.truncated).toBe(true)
            expect(metrics.longName?.title).toBe(state.longListName)
            expect(metrics.longName?.countInsideRow).toBe(true)

            // 抽屉滚动到底部后，最后一条列表与新建列表入口都可到达，页脚保持可见。
            const scrolled = await page.evaluate(() => {
                const drawer = document.querySelector<HTMLElement>('[role="dialog"]')!
                const body = drawer.querySelector<HTMLElement>('.caomei-drawer__body')!
                body.scrollTop = body.scrollHeight
                const bodyRect = body.getBoundingClientRect()
                const footer = drawer.querySelector<HTMLElement>('.drawer-footer')!.getBoundingClientRect()
                const create = drawer.querySelector<HTMLElement>('.sidebar-lists__create')!.getBoundingClientRect()
                const lastLink = [...drawer.querySelectorAll<HTMLElement>('.drawer-lists .sidebar-list-link')].at(-1)!.getBoundingClientRect()
                return {
                    createVisible: create.bottom <= bodyRect.bottom + 2 && create.top >= bodyRect.top - 2,
                    lastLinkVisible: lastLink.bottom <= bodyRect.bottom + 2 && lastLink.top >= bodyRect.top - 2,
                    footerVisible: footer.top < innerHeight && footer.bottom <= innerHeight + 1,
                }
            })
            expect(scrolled.createVisible).toBe(true)
            expect(scrolled.lastLinkVisible).toBe(true)
            expect(scrolled.footerVisible).toBe(true)
            await dialog.getByRole('button', { name: '关闭' }).click()
            await expect(dialog).toBeHidden()
        }
        expect(errors).toEqual([])
    } finally {
        if (state) {
            await cleanupSidebarFixtures(page, state)
        }
    }
})
