import { DEFAULT_USER_SETTINGS, type UserSettings } from '~~/shared/types/preferences'
import type { UserSettingsPatch } from '~~/shared/validation/preferences'

interface UserPreferencesState {
    userId: string | null
    settings: UserSettings
    ready: boolean
    loading: boolean
}

interface UserPreferencesResponse {
    settings: UserSettings
}

/**
 * 常规偏好的客户端状态：服务端持久化，跨设备一致。
 * 缓存按登录用户隔离；读取失败保持未就绪以便下次重试，写入失败回滚到上一次成功值。
 */
export function useUserPreferences() {
    const { user } = useAuth()
    const state = useState<UserPreferencesState>('user-preferences', () => ({
        userId: null,
        settings: { ...DEFAULT_USER_SETTINGS },
        ready: false,
        loading: false,
    }))
    const requestFetch = useRequestFetch()

    function currentUserId(): string | null {
        return user.value?.id ?? null
    }

    function resetForUser(userId: string | null): void {
        state.value = {
            userId,
            settings: { ...DEFAULT_USER_SETTINGS },
            ready: false,
            loading: false,
        }
    }

    async function refresh(force = false): Promise<void> {
        const userId = currentUserId()
        if (state.value.userId !== userId) {
            resetForUser(userId)
        }
        if (state.value.loading || (state.value.ready && !force)) {
            return
        }
        state.value.loading = true
        try {
            const result = await requestFetch<UserPreferencesResponse>('/api/settings/preferences')
            state.value.settings = { ...DEFAULT_USER_SETTINGS, ...result.settings }
            state.value.ready = true
        } catch {
            // 未登录或网络异常时保持默认值并允许下次重试，设置页仍可渲染。
            state.value.ready = false
        } finally {
            state.value.loading = false
        }
    }

    async function save(patch: UserSettingsPatch): Promise<UserSettings> {
        const previous = state.value.settings
        state.value.settings = { ...previous, ...patch }
        try {
            const result = await requestFetch<UserPreferencesResponse>('/api/settings/preferences', {
                method: 'PUT',
                body: patch,
            })
            state.value.settings = { ...DEFAULT_USER_SETTINGS, ...result.settings }
            state.value.userId = currentUserId()
            state.value.ready = true
            return state.value.settings
        } catch (error) {
            state.value.settings = previous
            throw error
        }
    }

    const settings = computed(() => state.value.settings)

    return { state, settings, refresh, save }
}
