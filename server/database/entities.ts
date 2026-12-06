import { EntitySchema } from 'typeorm'

export interface User {
    id: string
    username: string
    passwordHash: string
    createdAt: string
    updatedAt: string
}

export interface Session {
    id: string
    userId: string
    tokenHash: string
    expiresAt: string
    createdAt: string
}

export const UserSchema = new EntitySchema<User>({
    name: 'User',
    tableName: 'users',
    columns: {
        id: { type: 'text', primary: true },
        username: { type: 'text', unique: true },
        passwordHash: { type: 'text', name: 'password_hash' },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
    },
})

export const SessionSchema = new EntitySchema<Session>({
    name: 'Session',
    tableName: 'sessions',
    columns: {
        id: { type: 'text', primary: true },
        userId: { type: 'text', name: 'user_id' },
        tokenHash: { type: 'text', name: 'token_hash', unique: true },
        expiresAt: { type: 'text', name: 'expires_at' },
        createdAt: { type: 'text', name: 'created_at' },
    },
    indices: [
        { name: 'idx_sessions_user_id', columns: ['userId'] },
        { name: 'idx_sessions_expires_at', columns: ['expiresAt'] },
    ],
})
