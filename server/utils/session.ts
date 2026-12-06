import { deleteCookie, getCookie, getRequestProtocol, setCookie, type H3Event } from 'h3'
import { createSession, deleteSession, findSessionUser, SESSION_TTL_MS } from '../services/auth/sessions'
import { toPublicUser, type PublicUser } from '../services/auth/users'

export const SESSION_COOKIE = 'caomei_todo_session'

export async function startSession(event: H3Event, userId: string): Promise<void> {
    const { token } = await createSession(userId)
    setCookie(event, SESSION_COOKIE, token, {
        httpOnly: true,
        secure: getRequestProtocol(event) === 'https',
        sameSite: 'lax',
        path: '/',
        maxAge: Math.floor(SESSION_TTL_MS / 1000),
    })
}

export async function endSession(event: H3Event): Promise<void> {
    const token = getCookie(event, SESSION_COOKIE)
    if (token) {
        await deleteSession(token)
    }
    deleteCookie(event, SESSION_COOKIE, { path: '/' })
}

export async function getSessionUser(event: H3Event): Promise<PublicUser | null> {
    const token = getCookie(event, SESSION_COOKIE)
    if (!token) {
        return null
    }
    const user = await findSessionUser(token)
    return user ? toPublicUser(user) : null
}
