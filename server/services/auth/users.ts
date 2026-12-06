import { z } from 'zod'
import { getDataSource } from '../../database'
import { UserSchema, type User } from '../../database/entities'
import { uuidv7 } from '../../utils/id'
import { hashPassword, verifyPassword } from './password'

export const credentialsSchema = z.object({
    username: z.string().trim().min(1, '请输入用户名').max(64, '用户名过长'),
    password: z.string().min(8, '密码至少 8 位').max(128, '密码过长'),
})

export type Credentials = z.infer<typeof credentialsSchema>

export interface PublicUser {
    id: string
    username: string
}

export function toPublicUser(user: User): PublicUser {
    return { id: user.id, username: user.username }
}

export async function createUser(input: Credentials): Promise<PublicUser> {
    const credentials = credentialsSchema.parse(input)
    const dataSource = await getDataSource()
    const repository = dataSource.getRepository<User>(UserSchema)
    const existing = await repository.findOne({ where: { username: credentials.username } })
    if (existing) {
        throw new Error('用户名已存在')
    }
    const now = new Date().toISOString()
    const user: User = {
        id: uuidv7(),
        username: credentials.username,
        passwordHash: await hashPassword(credentials.password),
        createdAt: now,
        updatedAt: now,
    }
    await repository.save(user)
    return toPublicUser(user)
}

export async function findUserByUsername(username: string): Promise<User | null> {
    const dataSource = await getDataSource()
    return dataSource.getRepository<User>(UserSchema).findOne({ where: { username } })
}

export async function findUserById(id: string): Promise<User | null> {
    const dataSource = await getDataSource()
    return dataSource.getRepository<User>(UserSchema).findOne({ where: { id } })
}

export async function authenticate(username: string, password: string): Promise<User | null> {
    const user = await findUserByUsername(username)
    if (!user) {
        return null
    }
    const valid = await verifyPassword(password, user.passwordHash)
    return valid ? user : null
}

export async function countUsers(): Promise<number> {
    const dataSource = await getDataSource()
    return dataSource.getRepository<User>(UserSchema).count()
}
