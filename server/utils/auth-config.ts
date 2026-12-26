import type { DatabaseSync } from 'node:sqlite'
import type { BetterAuthOptions } from 'better-auth'
import { APIError } from 'better-auth/api'
import { profileNameSchema } from '../../shared/validation/profile'
import { uuidv7 } from './id'

export const AUTH_PASSWORD_MIN_LENGTH = 8
export const AUTH_PASSWORD_MAX_LENGTH = 128

export interface AuthConfigEnv {
    APP_URL: string
    SESSION_SECRET: string
    ALLOW_REGISTRATION: boolean
    AUTH_RATE_LIMIT_MAX: number
    AUTH_SIGNUP_RATE_LIMIT_MAX: number
}

/**
 * better-auth 布尔字段 / SQLite 0/1 的统一归一化，供登录拦截、会话防线与维护服务共用。
 */
export function isDisabledFlag(value: unknown): boolean {
    return value === true || value === 1 || value === '1' || value === 'true'
}

/**
 * 读取 better-auth user.disabled（SQLite integer / boolean 0/1）；未迁移的旧库会直接报错由调用方 fail-closed。
 */
export function isUserDisabled(database: DatabaseSync, userId: string): boolean {
    const row = database.prepare('SELECT "disabled" AS disabled FROM "user" WHERE "id" = ?').get(userId) as { disabled?: unknown } | undefined
    return isDisabledFlag(row?.disabled)
}

function countUsers(database: DatabaseSync): number {
    try {
        const row = database.prepare('SELECT COUNT(*) AS count FROM "user"').get() as { count?: number } | undefined
        return Number(row?.count ?? 0)
    } catch {
        return 0
    }
}

/**
 * 应用与测试共用的 better-auth 配置；禁止在客户端通过 API 修改 disabled。
 */
export function createAuthOptions(database: DatabaseSync, env: AuthConfigEnv): BetterAuthOptions {
    const trustedOrigins = [...new Set([
        env.APP_URL,
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:3001',
        'http://127.0.0.1:3001',
    ])]
    return {
        appName: 'caomei-todo',
        baseURL: env.APP_URL,
        secret: env.SESSION_SECRET,
        database,
        trustedOrigins,
        emailAndPassword: {
            enabled: true,
            minPasswordLength: AUTH_PASSWORD_MIN_LENGTH,
            maxPasswordLength: AUTH_PASSWORD_MAX_LENGTH,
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
        user: {
            additionalFields: {
                disabled: {
                    type: 'boolean' as const,
                    required: false,
                    defaultValue: false,
                    input: false,
                    returned: true,
                },
            },
        },
        databaseHooks: {
            user: {
                create: {
                    before: async (user) => {
                        if (!env.ALLOW_REGISTRATION && countUsers(database) > 0) {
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
            session: {
                create: {
                    before: async (session) => {
                        if (isUserDisabled(database, session.userId)) {
                            throw APIError.from('FORBIDDEN', {
                                message: '账号已被禁用，请联系维护者',
                                code: 'USER_DISABLED',
                            })
                        }
                    },
                    after: async (session) => {
                        // 关闭“登录检查后、插入前刚好被禁用”的并发窗口：命中时删除会话并中止登录。
                        if (session?.id && isUserDisabled(database, session.userId)) {
                            database.prepare('DELETE FROM "session" WHERE "id" = ?').run(session.id)
                            throw APIError.from('FORBIDDEN', {
                                message: '账号已被禁用，请联系维护者',
                                code: 'USER_DISABLED',
                            })
                        }
                    },
                },
            },
        },
    }
}
