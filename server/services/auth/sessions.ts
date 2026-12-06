import { createHash, randomBytes } from 'node:crypto'
import { getDataSource } from '../../database'
import { SessionSchema, UserSchema, type Session, type User } from '../../database/entities'
import { uuidv7 } from '../../utils/id'

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

export interface CreatedSession {
    token: string
    expiresAt: string
}

export function hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex')
}

export async function createSession(userId: string): Promise<CreatedSession> {
    const dataSource = await getDataSource()
    const token = randomBytes(32).toString('hex')
    const now = new Date()
    const session: Session = {
        id: uuidv7(),
        userId,
        tokenHash: hashToken(token),
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
    }
    await dataSource.getRepository<Session>(SessionSchema).save(session)
    return { token, expiresAt: session.expiresAt }
}

export async function findSessionUser(token: string): Promise<User | null> {
    const dataSource = await getDataSource()
    const session = await dataSource.getRepository<Session>(SessionSchema).findOne({
        where: { tokenHash: hashToken(token) },
    })
    if (!session) {
        return null
    }
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
        await dataSource.getRepository<Session>(SessionSchema).delete({ id: session.id })
        return null
    }
    return dataSource.getRepository<User>(UserSchema).findOne({ where: { id: session.userId } })
}

export async function deleteSession(token: string): Promise<void> {
    const dataSource = await getDataSource()
    await dataSource.getRepository<Session>(SessionSchema).delete({ tokenHash: hashToken(token) })
}
