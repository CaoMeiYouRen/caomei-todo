import { unlink } from 'node:fs/promises'
import type Database from 'better-sqlite3'
import { avatarDir, resolveAvatarPath } from '../avatars'
import { uuidv7 } from '../../utils/id'
import {
    assertUserMutationSchema,
    type UserInventoryReader,
    type UserInventoryRecord,
    type UserInventorySqlParam,
    type UserMutationApplyOptions,
} from './maintenance'

const CLEANUP_TABLES = [
    'user', 'session', 'account', 'verification', 'audit_log', 'change_log', 'client_ops',
    'lists', 'list_groups', 'list_members', 'list_invites', 'tasks', 'task_steps', 'task_occurrences',
    'tags', 'task_tags', 'attachments', 'reminders', 'reminder_fires', 'agents', 'ai_runs',
    'task_assignments', 'task_artifacts', 'mcp_requests', 'notification_channels', 'push_subscriptions',
    'user_preferences', 'share_notification_events', 'reminder_test_logs',
] as const

export interface UserCleanupFileCounts { planned: number, deleted: number, missing: number, failed: number, skipped: number }

export interface UserAnonymizationCounts { sessions: number, accounts: number, verifications: number, channels: number, pushSubscriptions: number, reminderTestLogs: number }

export interface UserCleanupApplyOptions extends UserMutationApplyOptions {
    attachmentsDir?: string
    backgroundsDir?: string
    avatarsDir?: string
}

export interface CleanupOperation { key: string, countSql: string, writeSql: string }

function cleanupTableNames(reader: UserInventoryReader): Set<string> {
    const rows = reader.all<{ name?: unknown }>('SELECT name FROM sqlite_master WHERE type = ?', ['table'])
    return new Set(rows.map((row) => String(row.name ?? '')))
}

/**
 * 物理清理 / 匿名化要求完整应用 schema，避免在缺表的旧库上半途删除。
 */
export function assertUserCleanupSchema(reader: UserInventoryReader): void {
    assertUserMutationSchema(reader)
    const tables = cleanupTableNames(reader)
    const missing = CLEANUP_TABLES.filter((table) => !tables.has(table))
    if (missing.length > 0) {
        throw new Error(`数据库缺少必要的数据表（请先启动应用完成迁移）：${missing.join(', ')}`)
    }
}

export function targetOf(user: UserInventoryRecord): { id: string, email: string, name: string } {
    return { id: user.id, email: user.email, name: user.name }
}

export function countRows(reader: UserInventoryReader, sql: string, params: UserInventorySqlParam[]): number {
    const rows = reader.all<{ count?: unknown }>(sql, params)
    return Number(rows[0]?.count ?? 0)
}

export function emptyAnonymizationCounts(): UserAnonymizationCounts {
    return { sessions: 0, accounts: 0, verifications: 0, channels: 0, pushSubscriptions: 0, reminderTestLogs: 0 }
}

export function emptyFileCounts(planned = 0, skipped = 0): UserCleanupFileCounts {
    return { planned, deleted: 0, missing: 0, failed: 0, skipped }
}

export function avatarPaths(userId: string, options: { avatarsDir?: string }): Array<string | null> {
    return [resolveAvatarPath(avatarDir(options.avatarsDir), userId)]
}

export async function cleanupFiles(paths: Array<string | null>): Promise<UserCleanupFileCounts> {
    const result: UserCleanupFileCounts = { planned: paths.length, deleted: 0, missing: 0, failed: 0, skipped: 0 }
    for (const path of paths) {
        if (!path) {
            result.skipped += 1
            continue
        }
        try {
            await unlink(path)
            result.deleted += 1
        } catch (error) {
            if ((error as { code?: string }).code === 'ENOENT') {
                result.missing += 1
            } else {
                result.failed += 1
            }
        }
    }
    return result
}

export function writeCleanupAudit(
    database: InstanceType<typeof Database>,
    action: 'user_anonymize' | 'user_purge',
    targetId: string,
    counts: object,
    now: Date,
): void {
    database.prepare(
        `INSERT INTO "audit_log" ("id", "actor_type", "actor_id", "action", "entity", "entity_id", "at", "meta")
         VALUES (?, 'system', NULL, ?, 'user', ?, ?, ?)`,
    ).run(uuidv7(now.getTime()), action, targetId, now.toISOString(), JSON.stringify({ action, counts }))
}

export function assertDisabledForCleanup(user: UserInventoryRecord): void {
    if (!user.disabled) {
        throw new Error('目标用户尚未禁用；请先执行 user:delete --apply --confirm <用户 ID 或邮箱> 软删除')
    }
}

export function planCounts(
    reader: UserInventoryReader,
    operations: CleanupOperation[],
    userId: string,
    oldEmail: string,
): Record<string, number> {
    const params: UserInventorySqlParam[] = [{ id: userId, email: oldEmail }]
    const counts: Record<string, number> = {}
    for (const operation of operations) {
        counts[operation.key] = countRows(reader, operation.countSql, params)
    }
    return counts
}

/**
 * better-auth 的 reset-password / delete-account token 行把 userId 存在 value 列；
 * 同时用 JS 做 Unicode 大小写折叠，避免 SQLite lower() 仅覆盖 ASCII。
 */
export function findVerificationIds(reader: UserInventoryReader, userId: string, email: string): string[] {
    const normalizedEmail = email.toLowerCase()
    const rows = reader.all<{ id?: unknown, identifier?: unknown, value?: unknown }>(
        'SELECT "id" AS id, "identifier" AS identifier, "value" AS value FROM "verification"',
    )
    return rows
        .filter((row) => {
            const identifier = String(row.identifier ?? '')
            const value = String(row.value ?? '')
            return identifier === email || identifier === userId || value === userId || identifier.toLowerCase() === normalizedEmail
        })
        .map((row) => String(row.id ?? ''))
        .filter(Boolean)
}

export function deleteVerificationRows(
    database: InstanceType<typeof Database>,
    reader: UserInventoryReader,
    userId: string,
    email: string,
): number {
    const ids = findVerificationIds(reader, userId, email)
    let deleted = 0
    for (const id of ids) {
        deleted += Number(database.prepare('DELETE FROM "verification" WHERE "id" = ?').run(id).changes)
    }
    return deleted
}
