export interface AuthUser {
    id: string
    username: string
}

interface SessionResponse {
    user: AuthUser
}

/**
 * 当前会话用户；SSR 时通过 useRequestFetch 转发 cookie。
 */
export function useAuth() {
    const user = useState<AuthUser | null>('auth-user', () => null)

    async function refreshSession(): Promise<AuthUser | null> {
        const requestFetch = useRequestFetch()
        try {
            const response = await requestFetch<SessionResponse>('/api/auth/session')
            user.value = response.user
        } catch {
            user.value = null
        }
        return user.value
    }

    async function logout(): Promise<void> {
        try {
            await $fetch('/api/auth/logout', { method: 'POST' })
        } finally {
            user.value = null
            await navigateTo('/login', { replace: true })
        }
    }

    return { user, refreshSession, logout }
}
