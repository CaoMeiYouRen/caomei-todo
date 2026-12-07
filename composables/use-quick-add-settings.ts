interface QuickAddSettingsState {
    enabled: boolean
    ready: boolean
}

const STORAGE_KEY = 'caomei-todo-quick-add'

/**
 * 快速添加智能识别开关；关闭后不高亮、不移除标题中的日期 / 时间 / 重复。
 */
export function useQuickAddSettings() {
    const state = useState<QuickAddSettingsState>('quick-add-settings', () => ({ enabled: true, ready: false }))

    function apply(value: boolean): void {
        state.value = { enabled: value, ready: true }
    }

    function setEnabled(value: boolean): void {
        apply(value)
        if (import.meta.client) {
            localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
        }
    }

    function refresh(): void {
        if (!import.meta.client) {
            return
        }
        const stored = localStorage.getItem(STORAGE_KEY)
        apply(stored === null ? true : stored === '1')
    }

    return { state, refresh, setEnabled }
}
