import { z } from 'zod'
import {
    AVATAR_MAX_SIZE_MB_DEFAULT,
    AVATAR_MAX_SIZE_MB_MAX,
    AVATAR_MAX_SIZE_MB_MIN,
} from './profile'

const booleanish = z.union([
    z.boolean(),
    z.enum(['true', 'false', '1', '0']),
]).transform((value) => value === true || value === 'true' || value === '1')

export const CHANGE_LOG_RETENTION_DAYS_DEFAULT = 90
export const CHANGE_LOG_RETENTION_DAYS_MIN = 7
export const CHANGE_LOG_RETENTION_DAYS_MAX = 3650

/**
 * 解析变更日志保留天数：缺省 / 非正整数 / 非整数回退默认 90；1–6 按最短 7 天；>3650 按上限 3650 天。
 */
export function resolveChangeLogRetentionDays(raw: unknown): number {
    let parsed = Number.NaN
    if (typeof raw === 'number') {
        parsed = raw
    } else if (typeof raw === 'string' && raw.trim() !== '') {
        parsed = Number(raw)
    }
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1) {
        return CHANGE_LOG_RETENTION_DAYS_DEFAULT
    }
    return Math.min(Math.max(parsed, CHANGE_LOG_RETENTION_DAYS_MIN), CHANGE_LOG_RETENTION_DAYS_MAX)
}

/**
 * 应用启动期环境变量。
 *
 * 只接受 SQLite（一期约束）；生产环境必须显式提供 SESSION_SECRET。
 */
export const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    APP_URL: z.string().url().default('http://localhost:3000'),
    DATABASE_URL: z.string()
        .refine((value) => value.startsWith('sqlite://'), 'DATABASE_URL 一期只接受 sqlite://')
        .default('sqlite://./data/caomei-todo.sqlite'),
    ALLOW_REGISTRATION: booleanish.default(false),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET 至少需要 32 个字符'),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(100),
    AUTH_SIGNUP_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(5),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    CRON_SECRET: z.string().min(16, 'CRON_SECRET 至少需要 16 个字符').optional(),
    VAPID_PUBLIC_KEY: z.string().trim().optional(),
    VAPID_PRIVATE_KEY: z.string().trim().optional(),
    VAPID_SUBJECT: z.string().trim().optional(),
    ENCRYPTION_KEY: z.string().min(16, 'ENCRYPTION_KEY 至少需要 16 个字符').optional(),
    MCP_TOKEN_PEPPER: z.string().min(32, 'MCP_TOKEN_PEPPER 至少需要 32 个字符').optional(),
    MCP_HTTP_BASE: z.string().url().optional(),
    AI_PRICING_JSON: z.string().trim().optional(),
    AGENT_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(120),
    ARTIFACTS_DIR: z.string().trim().default('./data/artifacts'),
    ATTACHMENTS_DIR: z.string().trim().default('./data/attachments'),
    AVATARS_DIR: z.string().trim().default('./data/attachments/avatars'),
    AVATAR_MAX_SIZE_MB: z.coerce.number().int()
        .min(AVATAR_MAX_SIZE_MB_MIN)
        .max(AVATAR_MAX_SIZE_MB_MAX)
        .default(AVATAR_MAX_SIZE_MB_DEFAULT),
    ATTACHMENT_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
    TRASH_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
    CHANGE_LOG_RETENTION_DAYS: z.preprocess(
        (value) => resolveChangeLogRetentionDays(value),
        z.number().int().min(CHANGE_LOG_RETENTION_DAYS_MIN).max(CHANGE_LOG_RETENTION_DAYS_MAX),
    ),
    MARKDOWN_MIRROR_PATH: z.string().trim().optional(),
})

export type AppEnv = z.infer<typeof envSchema>

let cached: AppEnv | null = null

/**
 * 解析环境变量；供启动期与测试共用。
 */
export function parseEnv(input: Record<string, unknown>): AppEnv {
    const result = envSchema.safeParse(input)
    if (!result.success) {
        const details = result.error.issues
            .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
            .join('; ')
        throw new Error(`环境变量校验失败：${details}`)
    }
    return result.data
}

/**
 * 读取并缓存环境变量；缺少关键变量时在启动期直接失败。
 */
export function getEnv(): AppEnv {
    cached ??= parseEnv(process.env)
    return cached
}

/**
 * 仅用于测试：清除缓存，避免跨用例污染。
 */
export function resetEnvCache(): void {
    cached = null
}
