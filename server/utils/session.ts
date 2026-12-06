import type { H3Event } from 'h3'
import { auth } from './auth'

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
    if (!session?.user) {
        throw createError({
            statusCode: 401,
            statusMessage: '请先登录',
        })
    }
    return {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
    }
}
