export type ThemeMode = 'light' | 'dark' | 'auto'

const STORAGE_KEY = 'caomei-todo-theme'

/**
 * 应用主题：light / dark / auto。
 *
 * `.dark` 类由本 composable 维护；系统跟随通过 matchMedia 计算，不依赖服务端。
 */
export function useAppTheme() {
    const mode = useState<ThemeMode>('theme-mode', () => 'auto')
    const isDark = useState<boolean>('theme-is-dark', () => false)

    function resolveDark(nextMode: ThemeMode): boolean {
        if (nextMode === 'dark') {
            return true
        }
        if (nextMode === 'light') {
            return false
        }
        return window.matchMedia('(prefers-color-scheme: dark)').matches
    }

    function apply(): void {
        if (!import.meta.client) {
            return
        }
        const dark = resolveDark(mode.value)
        isDark.value = dark
        document.documentElement.classList.toggle('dark', dark)
        document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }

    function setMode(nextMode: ThemeMode): void {
        mode.value = nextMode
        if (import.meta.client) {
            localStorage.setItem(STORAGE_KEY, nextMode)
            apply()
        }
    }

    function cycleMode(): void {
        const next: Record<ThemeMode, ThemeMode> = {
            light: 'dark',
            dark: 'auto',
            auto: 'light',
        }
        setMode(next[mode.value])
    }

    function init(): void {
        if (!import.meta.client) {
            return
        }
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored === 'light' || stored === 'dark' || stored === 'auto') {
            mode.value = stored
        }
        apply()

        const media = window.matchMedia('(prefers-color-scheme: dark)')
        media.addEventListener('change', apply)

        const density = window.matchMedia('(max-width: 767px)')
        const applyDensity = (): void => {
            if (density.matches) {
                document.documentElement.dataset.density = 'touch'
            } else {
                delete document.documentElement.dataset.density
            }
        }
        applyDensity()
        density.addEventListener('change', applyDensity)
    }

    const labels: Record<ThemeMode, string> = {
        light: '亮色',
        dark: '暗色',
        auto: '跟随系统',
    }

    return { mode, isDark, labels, setMode, cycleMode, init }
}
