import { chmodSync, closeSync, copyFileSync, existsSync, mkdtempSync, openSync, readSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import Database from 'better-sqlite3'

/**
 * 维护者 CLI 退出码契约：与 scripts/user-maintenance.ts 文档保持一致。
 */
export const USER_MAINTENANCE_EXIT_CODES = {
    ok: 0,
    usage: 1,
    dataSource: 2,
    notFound: 3,
} as const

export type UserMaintenanceExitCode = typeof USER_MAINTENANCE_EXIT_CODES[keyof typeof USER_MAINTENANCE_EXIT_CODES]

export interface UserSessionSummary {
    active: number
    total: number
}

export interface UserInventoryRecord {
    id: string
    email: string
    name: string
    emailVerified: boolean
    disabled: boolean
    createdAt: string
    updatedAt: string
    sessions: UserSessionSummary
}

export type UserInventorySqlParam = string | number | null

export interface UserInventoryReader {
    all<T>(sql: string, params?: UserInventorySqlParam[]): T[]
}

export interface ReadonlyUserDatabase {
    reader: UserInventoryReader
    sourcePath: string
    close(): void
}

export interface UserInventoryOptions {
    now?: Date
}

export interface MutationConfirmationInput {
    apply?: boolean
    dryRun?: boolean
    confirm?: string
    targetId: string
    targetEmail: string
}

export type MutationConfirmation =
    | { mode: 'dry-run' }
    | { mode: 'apply', confirmedBy: 'id' | 'email' }

interface UserInventoryRow {
    id: unknown
    email: unknown
    name: unknown
    emailVerified: unknown
    disabled?: unknown
    createdAt: unknown
    updatedAt: unknown
    totalSessions: unknown
    activeSessions: unknown
}

const REQUIRED_USER_COLUMNS = ['id', 'email', 'name', 'emailVerified', 'createdAt', 'updatedAt']
const REQUIRED_SESSION_COLUMNS = ['userId', 'expiresAt']

function asText(value: unknown): string {
    if (typeof value === 'string') {
        return value
    }
    if (value === null || value === undefined) {
        return ''
    }
    return String(value)
}

function asBoolean(value: unknown): boolean {
    return value === true || value === 1 || value === '1' || value === 'true'
}

function asCount(value: unknown): number {
    const count = Number(value ?? 0)
    return Number.isFinite(count) && count >= 0 ? count : 0
}

function isWalModeDatabase(path: string): boolean {
    const fd = openSync(path, 'r')
    try {
        const header = Buffer.alloc(20)
        const read = readSync(fd, header, 0, header.length, 0)
        return read >= 20 && header[18] === 2 && header[19] === 2
    } finally {
        closeSync(fd)
    }
}

function openReadonlyConnection(sourcePath: string): {
    database: InstanceType<typeof Database>
    cleanup: () => void
} {
    let tempDir: string | null = null
    let database: InstanceType<typeof Database> | null = null
    try {
        const sidecars = ['-wal', '-shm'].filter((suffix) => existsSync(`${sourcePath}${suffix}`))
        const needsSnapshot = isWalModeDatabase(sourcePath) || sidecars.length > 0
        let databasePath = sourcePath
        if (needsSnapshot) {
            tempDir = mkdtempSync(join(tmpdir(), 'caomei-user-inventory-'))
            chmodSync(tempDir, 0o700)
            databasePath = join(tempDir, basename(sourcePath))
            copyFileSync(sourcePath, databasePath)
            for (const suffix of sidecars) {
                copyFileSync(`${sourcePath}${suffix}`, `${databasePath}${suffix}`)
            }
        }
        database = new Database(databasePath, { readonly: true, fileMustExist: true })
        database.pragma('query_only = ON')
    } catch {
        try {
            database?.close()
        } catch {
            // 关闭失败时仍继续清理临时快照。
        }
        if (tempDir) {
            rmSync(tempDir, { recursive: true, force: true })
        }
        throw new Error('无法以只读方式打开数据库')
    }
    if (!database) {
        if (tempDir) {
            rmSync(tempDir, { recursive: true, force: true })
        }
        throw new Error('无法以只读方式打开数据库')
    }
    const opened = database
    const snapshotDir = tempDir
    return {
        database: opened,
        cleanup: () => {
            if (snapshotDir) {
                rmSync(snapshotDir, { recursive: true, force: true })
            }
        },
    }
}

/**
 * 以严格只读方式打开 SQLite。WAL / sidecar 场景先复制到权限受限临时快照并在结束后清理，
 * 避免只读打开改写源库 sidecar 或产生新文件。
 */
export function openReadonlyUserDatabase(sourcePath: string): ReadonlyUserDatabase {
    if (!sourcePath || sourcePath === ':memory:') {
        throw new Error('维护者 CLI 需要文件型 SQLite 数据库，不支持 :memory:')
    }
    if (!existsSync(sourcePath) || !statSync(sourcePath).isFile()) {
        throw new Error('数据库文件不存在')
    }
    const { database, cleanup } = openReadonlyConnection(sourcePath)
    const queryAll = <T>(sql: string, params: UserInventorySqlParam[] = []): T[] => {
        try {
            return database.prepare(sql).all(...params) as T[]
        } catch {
            throw new Error('读取用户元数据失败：数据库可能损坏或结构不兼容')
        }
    }
    let closed = false
    return {
        sourcePath,
        reader: { all: queryAll },
        close: () => {
            if (closed) {
                return
            }
            closed = true
            try {
                database.close()
            } finally {
                cleanup()
            }
        },
    }
}

function readTableColumns(reader: UserInventoryReader, table: 'user' | 'session'): Set<string> {
    const rows = reader.all<{ name?: unknown }>(`PRAGMA table_info("${table}")`)
    return new Set(rows.map((row) => asText(row.name)).filter(Boolean))
}

function assertInventorySchema(reader: UserInventoryReader): { hasDisabled: boolean } {
    const userColumns = readTableColumns(reader, 'user')
    const sessionColumns = readTableColumns(reader, 'session')
    const missingUser = REQUIRED_USER_COLUMNS.some((column) => !userColumns.has(column))
    const missingSession = REQUIRED_SESSION_COLUMNS.some((column) => !sessionColumns.has(column))
    if (userColumns.size === 0 || sessionColumns.size === 0 || missingUser || missingSession) {
        throw new Error('数据库缺少必要的 better-auth 表或列（user / session）')
    }
    return { hasDisabled: userColumns.has('disabled') }
}

function buildUserSelect(hasDisabled: boolean): string {
    const disabledColumn = hasDisabled ? 'u."disabled" AS disabled,' : '0 AS disabled,'
    return `SELECT u."id" AS id, u."email" AS email, u."name" AS name, u."emailVerified" AS emailVerified,
            ${disabledColumn}
            u."createdAt" AS createdAt, u."updatedAt" AS updatedAt,
            (SELECT COUNT(*) FROM "session" s WHERE s."userId" = u."id") AS totalSessions,
            (SELECT COUNT(*) FROM "session" s WHERE s."userId" = u."id" AND s."expiresAt" > ?) AS activeSessions
        FROM "user" u`
}

function mapUserRow(row: UserInventoryRow): UserInventoryRecord {
    return {
        id: asText(row.id),
        email: asText(row.email),
        name: asText(row.name),
        emailVerified: asBoolean(row.emailVerified),
        disabled: asBoolean(row.disabled),
        createdAt: asText(row.createdAt),
        updatedAt: asText(row.updatedAt),
        sessions: {
            active: asCount(row.activeSessions),
            total: asCount(row.totalSessions),
        },
    }
}

function queryUsers(reader: UserInventoryReader, options: UserInventoryOptions): UserInventoryRecord[] {
    const { hasDisabled } = assertInventorySchema(reader)
    const nowIso = (options.now ?? new Date()).toISOString()
    const rows = reader.all<UserInventoryRow>(
        `${buildUserSelect(hasDisabled)} ORDER BY lower(u."email") ASC, u."id" ASC`,
        [nowIso],
    )
    return rows.map(mapUserRow)
}

/**
 * 只读列出用户元数据与会话计数；默认按邮箱 / ID 排序，不读取 account / 任务等敏感表。
 */
export function listUserInventory(
    reader: UserInventoryReader,
    options: UserInventoryOptions = {},
): UserInventoryRecord[] {
    return queryUsers(reader, options)
}

/**
 * 只读查询单个用户（按 ID 或邮箱；邮箱大小写不敏感，支持 Unicode）。
 * 未找到返回 null；若存在多个仅大小写不同的邮箱匹配则 fail-closed；错误不回显输入。
 */
export function findUserInventory(
    reader: UserInventoryReader,
    target: string,
    options: UserInventoryOptions = {},
): UserInventoryRecord | null {
    const query = target.trim()
    if (!query) {
        throw new Error('需要用户 ID 或邮箱')
    }
    const users = queryUsers(reader, options)
    const byId = users.find((user) => user.id === query)
    if (byId) {
        return byId
    }
    const exactEmail = users.find((user) => user.email === query)
    if (exactEmail) {
        return exactEmail
    }
    const normalized = query.toLowerCase()
    const caseInsensitive = users.filter((user) => user.email.toLowerCase() === normalized)
    if (caseInsensitive.length > 1) {
        throw new Error('存在多个仅大小写不同的邮箱匹配，请使用用户 ID')
    }
    return caseInsensitive[0] ?? null
}

/**
 * 破坏性操作确认契约：默认 dry-run；写入必须显式 --apply 且 --confirm 匹配目标 ID 或邮箱。
 */
export function resolveMutationConfirmation(input: MutationConfirmationInput): MutationConfirmation {
    if (input.apply && input.dryRun) {
        throw new Error('--apply 与 --dry-run 不能同时使用')
    }
    if (input.confirm !== undefined && !input.apply) {
        throw new Error('--confirm 仅能配合 --apply 使用')
    }
    if (!input.apply) {
        return { mode: 'dry-run' }
    }
    const confirm = input.confirm?.trim() ?? ''
    if (!confirm) {
        throw new Error('变更操作需要显式 --apply 与 --confirm <目标用户 ID 或邮箱>')
    }
    const targetId = input.targetId.trim()
    const targetEmail = input.targetEmail.trim()
    if (targetId && confirm === targetId) {
        return { mode: 'apply', confirmedBy: 'id' }
    }
    if (targetEmail && confirm.toLowerCase() === targetEmail.toLowerCase()) {
        return { mode: 'apply', confirmedBy: 'email' }
    }
    throw new Error('--confirm 必须与目标用户 ID 或邮箱一致')
}
