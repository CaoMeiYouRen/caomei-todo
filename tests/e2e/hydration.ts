import type { Page } from '@playwright/test'

interface NuxtWindow {
    useNuxtApp?: () => { isHydrating?: boolean }
}

/**
 * 等待 Vue 客户端 hydration 完成。
 *
 * SSR 已输出 DOM，但事件监听在 hydration 时才挂载；共享 runner 抖动时，
 * goto 后立刻点击 / 回车会命中「按钮存在但没有监听」的窗口，交互被静默丢弃。
 */
export async function waitForHydration(page: Page): Promise<void> {
    await page.waitForFunction(() => {
        const nuxtWindow = window as unknown as NuxtWindow
        return nuxtWindow.useNuxtApp?.().isHydrating === false
    }, undefined, { timeout: 15_000 })
}

/**
 * 导航到页面并等待 hydration 完成。
 *
 * 仅用于满足判据的用例：完整文档加载 + 首个动作依赖客户端监听 / onMounted 状态，
 * 且没有同步屏障（例如 `waitForLoadState('networkidle')` 或已有元素就绪断言）保证监听已挂载。
 * 详见 `docs/standards/e2e-known-skips.md` §5 的有限迁移清单与复现命令。
 */
export async function gotoHydrated(page: Page, url: string): Promise<void> {
    await page.goto(url)
    await waitForHydration(page)
}
