/**
 * 移动端软键盘 / 视口高度适配：跟踪 visualViewport，把可用高度写入 CSS 变量。
 * 聚焦输入框且键盘压缩视口时，把输入框滚动到可视区域中间。
 */
export default defineNuxtPlugin(() => {
    const root = document.documentElement

    const updateHeight = (): void => {
        const height = window.visualViewport?.height ?? window.innerHeight
        root.style.setProperty('--app-vv-height', `${Math.round(height)}px`)
    }

    const onFocusIn = (event: FocusEvent): void => {
        const target = event.target as HTMLElement | null
        if (!target || !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
            return
        }
        const viewportHeight = window.visualViewport?.height ?? window.innerHeight
        if (viewportHeight < window.innerHeight - 120) {
            window.setTimeout(() => {
                target.scrollIntoView({ block: 'center', behavior: 'smooth' })
            }, 80)
        }
    }

    updateHeight()
    window.visualViewport?.addEventListener('resize', updateHeight)
    window.visualViewport?.addEventListener('scroll', updateHeight)
    window.addEventListener('orientationchange', updateHeight)
    document.addEventListener('focusin', onFocusIn)
})
