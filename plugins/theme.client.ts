/**
 * 客户端主题初始化：等首屏 hydration / Suspense 结束后再读取 localStorage，
 * 避免设置页非 auto 主题在 hydration 期间改变响应式状态导致 SSR / 客户端不一致。
 * 首屏颜色由 nuxt.config 的内联脚本提前应用到 html，这里负责同步状态与后续系统主题 / 密度变化。
 */
export default defineNuxtPlugin((nuxtApp) => {
    const { init } = useAppTheme()
    const scheduleInit = (): void => {
        window.setTimeout(() => {
            init()
        }, 0)
    }
    if (nuxtApp.isHydrating) {
        nuxtApp.hooks.hookOnce('app:suspense:resolve', scheduleInit)
    } else {
        scheduleInit()
    }
})
