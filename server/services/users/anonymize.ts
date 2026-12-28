import {
    ANONYMIZED_USER_NAME,
    anonymizedEmailFor,
    createDatabaseReader,
    findUserInventory,
    openWritableConnection,
    resolveMutationConfirmation,
    type UserInventoryReader,
    type UserInventoryRecord,
    type UserInventorySqlParam,
} from './maintenance'
import {
    assertDisabledForCleanup,
    assertUserCleanupSchema,
    avatarPaths,
    cleanupFiles,
    deleteVerificationRows,
    emptyAnonymizationCounts,
    emptyFileCounts,
    findVerificationIds,
    planCounts,
    targetOf,
    writeCleanupAudit,
    type CleanupOperation,
    type UserAnonymizationCounts,
    type UserCleanupApplyOptions,
    type UserCleanupFileCounts,
} from './cleanup'

export interface UserAnonymizationResult {
    action: 'anonymize'
    applied: boolean
    target: { id: string, email: string, name: string }
    anonymizedEmail: string
    before: { disabled: boolean, sessions: number }
    changed: boolean
    counts: UserAnonymizationCounts
    files: UserCleanupFileCounts
    confirmedBy?: 'id' | 'email'
}

function anonymizationOperations(): CleanupOperation[] {
    const definitions: Array<[string, string, string]> = [
        ['sessions', 'SELECT COUNT(*) AS count FROM "session" WHERE "userId" = @id', 'DELETE FROM "session" WHERE "userId" = @id'],
        ['accounts', 'SELECT COUNT(*) AS count FROM "account" WHERE "userId" = @id', 'DELETE FROM "account" WHERE "userId" = @id'],
        ['channels', 'SELECT COUNT(*) AS count FROM "notification_channels" WHERE "user_id" = @id', 'DELETE FROM "notification_channels" WHERE "user_id" = @id'],
        ['pushSubscriptions', 'SELECT COUNT(*) AS count FROM "push_subscriptions" WHERE "user_id" = @id', 'DELETE FROM "push_subscriptions" WHERE "user_id" = @id'],
        ['reminderTestLogs', 'SELECT COUNT(*) AS count FROM "reminder_test_logs" WHERE "user_id" = @id', 'DELETE FROM "reminder_test_logs" WHERE "user_id" = @id'],
    ]
    return definitions.map(([key, countSql, writeSql]) => ({ key, countSql, writeSql }))
}

function readUserImage(reader: UserInventoryReader, userId: string): string | null {
    const rows = reader.all<{ image?: unknown }>('SELECT "image" AS image FROM "user" WHERE "id" = ?', [userId])
    return typeof rows[0]?.image === 'string' && rows[0].image ? rows[0].image : null
}

/**
 * 匿名化 dry-run 计划：要求目标已禁用；不写库、不删除文件。
 */
export function planUserAnonymization(
    reader: UserInventoryReader,
    user: UserInventoryRecord,
    options: { avatarsDir?: string } = {},
): UserAnonymizationResult {
    assertUserCleanupSchema(reader)
    assertDisabledForCleanup(user)
    const counts = emptyAnonymizationCounts()
    const planned = planCounts(reader, anonymizationOperations(), user.id, user.email)
    for (const key of Object.keys(counts) as Array<keyof UserAnonymizationCounts>) {
        counts[key] = planned[key] ?? 0
    }
    counts.verifications = findVerificationIds(reader, user.id, user.email).length
    const anonymizedEmail = anonymizedEmailFor(user.id)
    const filePaths = avatarPaths(user.id, options)
    const changed = user.email !== anonymizedEmail
        || user.name !== ANONYMIZED_USER_NAME
        || user.emailVerified
        || readUserImage(reader, user.id) !== null
        || Object.values(counts).some((value) => value > 0)
    return {
        action: 'anonymize',
        applied: false,
        target: targetOf(user),
        anonymizedEmail,
        before: { disabled: user.disabled, sessions: user.sessions.total },
        changed,
        counts,
        files: emptyFileCounts(filePaths.length, filePaths.filter((path) => !path).length),
    }
}

/**
 * 匿名化：目标必须已禁用；删除会话 / 凭据账户 / 验证记录 / 外部通知通道，改写 user 身份字段并清空头像；
 * 保留任务 / 列表 / 附件数据；事务失败整体回滚，头像文件在事务提交后清理。
 */
export async function applyUserAnonymization(
    sourcePath: string,
    userId: string,
    options: UserCleanupApplyOptions,
): Promise<UserAnonymizationResult | null> {
    const now = options.now ?? new Date()
    const database = openWritableConnection(sourcePath)
    let filePaths: Array<string | null> = []
    let result: UserAnonymizationResult | null = null
    try {
        const reader = createDatabaseReader(database)
        assertUserCleanupSchema(reader)
        const params: UserInventorySqlParam[] = [{ id: userId, email: '' }]
        const transaction = database.transaction((): UserAnonymizationResult | null => {
            const user = findUserInventory(reader, userId, { now })
            if (!user || user.id !== userId) {
                return null
            }
            assertDisabledForCleanup(user)
            const confirmation = resolveMutationConfirmation({
                apply: true,
                confirm: options.confirm,
                targetId: user.id,
                targetEmail: user.email,
            })
            if (confirmation.mode !== 'apply') {
                throw new Error('变更操作需要显式确认')
            }
            params[0] = { id: user.id, email: user.email }
            const counts = emptyAnonymizationCounts()
            for (const operation of anonymizationOperations()) {
                const changes = Number(database.prepare(operation.writeSql).run(...params).changes)
                counts[operation.key as keyof UserAnonymizationCounts] = changes
            }
            counts.verifications = deleteVerificationRows(database, reader, user.id, user.email)
            const anonymizedEmail = anonymizedEmailFor(user.id)
            const timestamp = now.toISOString()
            const userChanged = user.email !== anonymizedEmail
                || user.name !== ANONYMIZED_USER_NAME
                || user.emailVerified
                || readUserImage(reader, user.id) !== null
                || Object.values(counts).some((value) => value > 0)
            if (userChanged) {
                database.prepare(
                    `UPDATE "user"
                     SET "email" = ?, "name" = ?, "emailVerified" = 0, "image" = NULL, "disabled" = 1, "updatedAt" = ?
                     WHERE "id" = ?`,
                ).run(anonymizedEmail, ANONYMIZED_USER_NAME, timestamp, user.id)
                writeCleanupAudit(database, 'user_anonymize', user.id, counts, now)
            }
            filePaths = avatarPaths(user.id, options)
            return {
                action: 'anonymize',
                applied: true,
                target: targetOf(user),
                anonymizedEmail,
                before: { disabled: user.disabled, sessions: user.sessions.total },
                changed: userChanged,
                counts,
                files: emptyFileCounts(filePaths.length, filePaths.filter((path) => !path).length),
                confirmedBy: confirmation.confirmedBy,
            }
        })
        result = transaction.immediate()
    } finally {
        database.close()
    }
    if (result) {
        result.files = await cleanupFiles(filePaths)
    }
    return result
}
