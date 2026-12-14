import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import { getEnv } from '../../shared/validation/env'
import { profileNameSchema } from '../../shared/validation/profile'
import { resolveSqlitePath } from '../database'
import { uuidv7 } from './id'

const env = getEnv()
const databasePath = resolveSqlitePath(env.DATABASE_URL)
if (databasePath !== ':memory:') {
    mkdirSync(dirname(databasePath), { recursive: true })
}

const database = new DatabaseSync(databasePath)
database.exec('PRAGMA journal_mode = WAL')
database.exec('PRAGMA foreign_keys = ON')

function countUsers(): number {
    try {
        const row = database.prepare('SELECT COUNT(*) AS count FROM "user"').get() as { count?: number } | undefined
        return Number(row?.count ?? 0)
    } catch {
        return 0
    }
}

const trustedOrigins = [...new Set([
    env.APP_URL,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
])]

export const auth = betterAuth({
    appName: 'caomei-todo',
    baseURL: env.APP_URL,
    secret: env.SESSION_SECRET,
    database,
    trustedOrigins,
    emailAndPassword: {
        enabled: true,
        minPasswordLength: 8,
        maxPasswordLength: 128,
        // 首用户始终允许创建；后续注册受 ALLOW_REGISTRATION 控制（见 databaseHooks）。
        disableSignUp: false,
    },
    session: {
        expiresIn: 60 * 60 * 24 * 30,
        updateAge: 60 * 60 * 24,
    },
    rateLimit: {
        window: 60,
        max: env.AUTH_RATE_LIMIT_MAX,
        customRules: {
            '/sign-in/*': { window: 60, max: 10 },
            '/sign-up/*': { window: 60, max: env.AUTH_SIGNUP_RATE_LIMIT_MAX },
            '/sign-out': { window: 60, max: 10 },
        },
    },
    advanced: {
        database: {
            generateId: () => uuidv7(),
        },
    },
    databaseHooks: {
        user: {
            create: {
                before: async (user) => {
                    if (!env.ALLOW_REGISTRATION && countUsers() > 0) {
                        throw APIError.from('BAD_REQUEST', {
                            message: '注册已关闭，请联系管理员创建账号',
                            code: 'REGISTRATION_DISABLED',
                        })
                    }
                    return { data: user }
                },
            },
            update: {
                before: async (user) => {
                    if (typeof user.name === 'string') {
                        const parsed = profileNameSchema.safeParse(user.name)
                        if (!parsed.success) {
                            throw APIError.from('BAD_REQUEST', {
                                message: parsed.error.issues[0]?.message ?? '昵称无效',
                                code: 'INVALID_NAME',
                            })
                        }
                        return { data: { ...user, name: parsed.data } }
                    }
                },
            },
        },
    },
})

export function closeAuthDatabase(): void {
    database.close()
}

export function isRegistrationAllowed(): boolean {
    return env.ALLOW_REGISTRATION || countUsers() === 0
}
