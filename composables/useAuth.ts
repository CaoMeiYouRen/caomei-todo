import { authClient } from '~/lib/auth-client'

export interface AuthUser {
    id: string
    email: string
    name: string
    image?: string | null
}

interface SessionResponse {
    session: unknown
    user: AuthUser
}

interface AuthErrorLike {
    message?: string
}

function messageOf(error: AuthErrorLike | null | undefined): string {
    return error?.message ?? '操作失败，请稍后重试'
}

/**
 * 当前会话用户；SSR 时通过 useRequestFetch 转发 cookie。
 */
export function useAuth() {
    const user = useState<AuthUser | null>('auth-user', () => null)

    async function refreshSession(): Promise<AuthUser | null> {
        const requestFetch = useRequestFetch()
        try {
            const response = await requestFetch<SessionResponse | null>('/api/auth/get-session')
            user.value = response?.user ?? null
        } catch {
            user.value = null
        }
        return user.value
    }

    async function login(email: string, password: string): Promise<AuthUser | null> {
        const { error } = await authClient.signIn.email({ email, password })
        if (error) {
            throw new Error(messageOf(error))
        }
        return refreshSession()
    }

    async function register(name: string, email: string, password: string): Promise<AuthUser | null> {
        const { error } = await authClient.signUp.email({ name, email, password })
        if (error) {
            throw new Error(messageOf(error))
        }
        return refreshSession()
    }

    async function logout(): Promise<void> {
        try {
            await authClient.signOut()
        } finally {
            user.value = null
            await navigateTo('/login', { replace: true })
        }
    }

    return { user, refreshSession, login, register, logout }
}
