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
