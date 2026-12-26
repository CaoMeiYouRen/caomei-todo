import type { H3Event } from 'h3'
import { auth } from './auth'
import { isDisabledFlag } from './auth-config'

export interface SessionUser {
    id: string
    email: string
    name: string
}

/**
 * 读取当前登录用户；未登录一律 401，业务接口不返回匿名数据。
 */
export async function requireUser(event: H3Event): Promise<SessionUser> {
    const session = await auth.api.getSession({ headers: event.headers })
    const disabled = (session?.user as { disabled?: unknown } | undefined)?.disabled
    if (!session?.user || isDisabledFlag(disabled)) {
        throw createError({
            statusCode: 401,
            message: '请先登录',
        })
    }
    return {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
    }
}
