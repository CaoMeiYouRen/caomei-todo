import { attachmentDir, resolveAttachmentPath } from '../attachments'
import { backgroundDir, resolveBackgroundPath } from '../list-backgrounds'
import {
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

export interface UserPurgeCounts extends UserAnonymizationCounts {
    preferences: number
    clientOps: number
    lists: number
    listGroups: number
    listMembers: number
    listInvitesDeleted: number
    listInvitesUsedByCleared: number
    tags: number
    tasks: number
    taskSteps: number
    taskOccurrences: number
    taskTags: number
    attachments: number
    reminders: number
    reminderFires: number
    agents: number
    aiRuns: number
    taskAssignments: number
    taskArtifacts: number
    mcpRequests: number
    shareNotifications: number
    clearedTaskAssignees: number
    changeLogsDeleted: number
    changeLogsScrubbed: number
    users: number
}

export interface UserPurgeResult {
    action: 'purge'
    applied: boolean
    target: { id: string, email: string, name: string }
    before: { disabled: boolean, sessions: number }
    changed: boolean
    counts: UserPurgeCounts
    files: UserCleanupFileCounts
    confirmedBy?: 'id' | 'email'
}

function collectPurgeFilePaths(
    reader: UserInventoryReader,
    userId: string,
    options: { attachmentsDir?: string, backgroundsDir?: string, avatarsDir?: string },
): Array<string | null> {
    const attachmentRows = reader.all<{ storage_key?: unknown }>(
        `SELECT "storage_key" FROM "attachments"
         WHERE "task_id" IN (
             SELECT "id" FROM "tasks" WHERE "list_id" IN (SELECT "id" FROM "lists" WHERE "owner_id" = ?)
         )`,
        [userId],
    )
    const backgroundRows = reader.all<{ background_key?: unknown }>(
        `SELECT "background_key" FROM "lists"
         WHERE "owner_id" = ? AND "background_key" LIKE 'custom:%'
           AND NOT EXISTS (
               SELECT 1 FROM "lists" AS other
               WHERE other."background_key" = "lists"."background_key" AND other."owner_id" != ?
           )`,
        [userId, userId],
    )
    const attachmentsDirectory = attachmentDir(options.attachmentsDir)
    const backgroundsDirectory = backgroundDir(options.backgroundsDir)
    const paths: Array<string | null> = []
    for (const row of attachmentRows) {
        paths.push(resolveAttachmentPath(attachmentsDirectory, String(row.storage_key ?? '')))
    }
    for (const row of backgroundRows) {
        paths.push(resolveBackgroundPath(backgroundsDirectory, String(row.background_key ?? '').slice('custom:'.length)))
    }
    paths.push(...avatarPaths(userId, options))
    return paths
}

function emptyPurgeCounts(): UserPurgeCounts {
    return {
        sessions: 0, accounts: 0, verifications: 0, channels: 0, pushSubscriptions: 0, reminderTestLogs: 0,
        preferences: 0, clientOps: 0, lists: 0, listGroups: 0, listMembers: 0, listInvitesDeleted: 0,
        listInvitesUsedByCleared: 0, tags: 0, tasks: 0, taskSteps: 0, taskOccurrences: 0, taskTags: 0,
        attachments: 0, reminders: 0, reminderFires: 0, agents: 0, aiRuns: 0, taskAssignments: 0,
        taskArtifacts: 0, mcpRequests: 0, shareNotifications: 0, clearedTaskAssignees: 0,
        changeLogsDeleted: 0, changeLogsScrubbed: 0, users: 0,
    }
}

function purgeOperations(): CleanupOperation[] {
    const ownedLists = 'SELECT "id" FROM "lists" WHERE "owner_id" = @id'
    const ownedTasks = `SELECT "id" FROM "tasks" WHERE "list_id" IN (${ownedLists})`
    const ownedSteps = `SELECT "id" FROM "task_steps" WHERE "task_id" IN (${ownedTasks})`
    const ownedAgents = 'SELECT "id" FROM "agents" WHERE "owner_id" = @id'
    const ownedGroups = 'SELECT "id" FROM "list_groups" WHERE "owner_id" = @id'
    const ownedTags = 'SELECT "id" FROM "tags" WHERE "owner_id" = @id'
    const ownedReminders = `SELECT "id" FROM "reminders" WHERE "task_id" IN (${ownedTasks})`
    const ownedAiRuns = `SELECT "id" FROM "ai_runs" WHERE "task_id" IN (${ownedTasks}) OR "agent_id" IN (${ownedAgents})`
    const logDelete = `"list_id" IN (${ownedLists})
        OR ("entity" = 'list' AND "entity_id" IN (${ownedLists}))
        OR ("entity" = 'list_group' AND "entity_id" IN (${ownedGroups}))
        OR ("entity" = 'tag' AND "entity_id" IN (${ownedTags}))
        OR ("entity" = 'task' AND "entity_id" IN (${ownedTasks}))
        OR ("entity" = 'step' AND "entity_id" IN (${ownedSteps}))
        OR ("entity" = 'reminder' AND "entity_id" IN (${ownedReminders}))`
    const logScrub = `(("actor_type" = 'user' AND "actor_id" = @id)
        OR ("actor_type" = 'agent' AND "actor_id" IN (${ownedAgents}))) AND NOT COALESCE((${logDelete}), 0)`
    const defs: Array<[string, string, string]> = [
        ['changeLogsScrubbed', `SELECT COUNT(*) AS count FROM "change_log" WHERE ${logScrub}`, `UPDATE "change_log" SET "actor_id" = NULL WHERE ${logScrub}`],
        ['changeLogsDeleted', `SELECT COUNT(*) AS count FROM "change_log" WHERE ${logDelete}`, `DELETE FROM "change_log" WHERE ${logDelete}`],
        [
            'clearedTaskAssignees',
            `SELECT COUNT(*) AS count FROM "tasks" WHERE "list_id" NOT IN (${ownedLists}) AND (("assignee_type" = 'user' AND "assignee_id" = @id) OR ("assignee_type" = 'agent' AND "assignee_id" IN (${ownedAgents})))`,
            `UPDATE "tasks" SET "assignee_type" = NULL, "assignee_id" = NULL WHERE "list_id" NOT IN (${ownedLists}) AND (("assignee_type" = 'user' AND "assignee_id" = @id) OR ("assignee_type" = 'agent' AND "assignee_id" IN (${ownedAgents})))`,
        ],
        [
            'listInvitesUsedByCleared',
            `SELECT COUNT(*) AS count FROM "list_invites" WHERE "used_by" = @id AND "list_id" NOT IN (${ownedLists}) AND "created_by" != @id`,
            `UPDATE "list_invites" SET "used_by" = NULL WHERE "used_by" = @id AND "list_id" NOT IN (${ownedLists}) AND "created_by" != @id`,
        ],
        [
            'shareNotifications',
            `SELECT COUNT(*) AS count FROM "share_notification_events" WHERE "recipient_id" = @id OR "actor_id" = @id OR "list_id" IN (${ownedLists})`,
            `DELETE FROM "share_notification_events" WHERE "recipient_id" = @id OR "actor_id" = @id OR "list_id" IN (${ownedLists})`,
        ],
        [
            'listMembers',
            `SELECT COUNT(*) AS count FROM "list_members" WHERE "list_id" IN (${ownedLists}) OR ("principal_type" = 'user' AND "principal_id" = @id) OR ("principal_type" = 'agent' AND "principal_id" IN (${ownedAgents}))`,
            `DELETE FROM "list_members" WHERE "list_id" IN (${ownedLists}) OR ("principal_type" = 'user' AND "principal_id" = @id) OR ("principal_type" = 'agent' AND "principal_id" IN (${ownedAgents}))`,
        ],
        [
            'listInvitesDeleted',
            `SELECT COUNT(*) AS count FROM "list_invites" WHERE "list_id" IN (${ownedLists}) OR "created_by" = @id`,
            `DELETE FROM "list_invites" WHERE "list_id" IN (${ownedLists}) OR "created_by" = @id`,
        ],
        [
            'taskArtifacts',
            `SELECT COUNT(*) AS count FROM "task_artifacts" WHERE "task_id" IN (${ownedTasks}) OR "ai_run_id" IN (${ownedAiRuns})`,
            `DELETE FROM "task_artifacts" WHERE "task_id" IN (${ownedTasks}) OR "ai_run_id" IN (${ownedAiRuns})`,
        ],
        [
            'taskAssignments',
            `SELECT COUNT(*) AS count FROM "task_assignments" WHERE "task_id" IN (${ownedTasks}) OR "agent_id" IN (${ownedAgents})`,
            `DELETE FROM "task_assignments" WHERE "task_id" IN (${ownedTasks}) OR "agent_id" IN (${ownedAgents})`,
        ],
        [
            'aiRuns',
            `SELECT COUNT(*) AS count FROM "ai_runs" WHERE "task_id" IN (${ownedTasks}) OR "agent_id" IN (${ownedAgents})`,
            `DELETE FROM "ai_runs" WHERE "task_id" IN (${ownedTasks}) OR "agent_id" IN (${ownedAgents})`,
        ],
        ['mcpRequests', `SELECT COUNT(*) AS count FROM "mcp_requests" WHERE "agent_id" IN (${ownedAgents})`, `DELETE FROM "mcp_requests" WHERE "agent_id" IN (${ownedAgents})`],
        [
            'reminderFires',
            `SELECT COUNT(*) AS count FROM "reminder_fires" WHERE "task_id" IN (${ownedTasks}) OR "reminder_id" IN (${ownedReminders})`,
            `DELETE FROM "reminder_fires" WHERE "task_id" IN (${ownedTasks}) OR "reminder_id" IN (${ownedReminders})`,
        ],
        ['reminders', `SELECT COUNT(*) AS count FROM "reminders" WHERE "task_id" IN (${ownedTasks})`, `DELETE FROM "reminders" WHERE "task_id" IN (${ownedTasks})`],
        ['attachments', `SELECT COUNT(*) AS count FROM "attachments" WHERE "task_id" IN (${ownedTasks})`, `DELETE FROM "attachments" WHERE "task_id" IN (${ownedTasks})`],
        [
            'taskTags',
            `SELECT COUNT(*) AS count FROM "task_tags" WHERE "task_id" IN (${ownedTasks}) OR "tag_id" IN (${ownedTags})`,
            `DELETE FROM "task_tags" WHERE "task_id" IN (${ownedTasks}) OR "tag_id" IN (${ownedTags})`,
        ],
        ['taskSteps', `SELECT COUNT(*) AS count FROM "task_steps" WHERE "task_id" IN (${ownedTasks})`, `DELETE FROM "task_steps" WHERE "task_id" IN (${ownedTasks})`],
        ['taskOccurrences', `SELECT COUNT(*) AS count FROM "task_occurrences" WHERE "task_id" IN (${ownedTasks})`, `DELETE FROM "task_occurrences" WHERE "task_id" IN (${ownedTasks})`],
        ['tasks', `SELECT COUNT(*) AS count FROM "tasks" WHERE "list_id" IN (${ownedLists})`, `DELETE FROM "tasks" WHERE "list_id" IN (${ownedLists})`],
        ['lists', 'SELECT COUNT(*) AS count FROM "lists" WHERE "owner_id" = @id', 'DELETE FROM "lists" WHERE "owner_id" = @id'],
        ['listGroups', 'SELECT COUNT(*) AS count FROM "list_groups" WHERE "owner_id" = @id', 'DELETE FROM "list_groups" WHERE "owner_id" = @id'],
        ['tags', 'SELECT COUNT(*) AS count FROM "tags" WHERE "owner_id" = @id', 'DELETE FROM "tags" WHERE "owner_id" = @id'],
        ['agents', 'SELECT COUNT(*) AS count FROM "agents" WHERE "owner_id" = @id', 'DELETE FROM "agents" WHERE "owner_id" = @id'],
        ['preferences', 'SELECT COUNT(*) AS count FROM "user_preferences" WHERE "user_id" = @id', 'DELETE FROM "user_preferences" WHERE "user_id" = @id'],
        ['clientOps', 'SELECT COUNT(*) AS count FROM "client_ops" WHERE "user_id" = @id', 'DELETE FROM "client_ops" WHERE "user_id" = @id'],
        ['channels', 'SELECT COUNT(*) AS count FROM "notification_channels" WHERE "user_id" = @id', 'DELETE FROM "notification_channels" WHERE "user_id" = @id'],
        ['pushSubscriptions', 'SELECT COUNT(*) AS count FROM "push_subscriptions" WHERE "user_id" = @id', 'DELETE FROM "push_subscriptions" WHERE "user_id" = @id'],
        ['reminderTestLogs', 'SELECT COUNT(*) AS count FROM "reminder_test_logs" WHERE "user_id" = @id', 'DELETE FROM "reminder_test_logs" WHERE "user_id" = @id'],
        ['sessions', 'SELECT COUNT(*) AS count FROM "session" WHERE "userId" = @id', 'DELETE FROM "session" WHERE "userId" = @id'],
        ['accounts', 'SELECT COUNT(*) AS count FROM "account" WHERE "userId" = @id', 'DELETE FROM "account" WHERE "userId" = @id'],
        ['users', 'SELECT COUNT(*) AS count FROM "user" WHERE "id" = @id', 'DELETE FROM "user" WHERE "id" = @id'],
    ]
    return defs.map(([key, countSql, writeSql]) => ({ key, countSql, writeSql }))
}

/**
 * 物理清理 dry-run 计划：汇总将被删除的用户 / 列表 / 任务 / 附件 / 文件等计数；不写库、不删文件。
 */
export function planUserPurge(
    reader: UserInventoryReader,
    user: UserInventoryRecord,
    options: { attachmentsDir?: string, backgroundsDir?: string, avatarsDir?: string } = {},
): UserPurgeResult {
    assertUserCleanupSchema(reader)
    assertDisabledForCleanup(user)
    const counts = emptyPurgeCounts()
    const planned = planCounts(reader, purgeOperations(), user.id, user.email)
    for (const key of Object.keys(counts) as Array<keyof UserPurgeCounts>) {
        counts[key] = planned[key] ?? 0
    }
    counts.verifications = findVerificationIds(reader, user.id, user.email).length
    const filePaths = collectPurgeFilePaths(reader, user.id, options)
    return {
        action: 'purge',
        applied: false,
        target: targetOf(user),
        before: { disabled: user.disabled, sessions: user.sessions.total },
        changed: true,
        counts,
        files: emptyFileCounts(filePaths.length, filePaths.filter((path) => !path).length),
    }
}

/**
 * 物理清理：目标必须已禁用；在单个立即写事务内删除用户及其自有数据与 auth 行、清理跨用户引用与 change_log，
 * 事务提交后按明确路径删除附件、背景与头像文件，并写入审计日志。
 */
export async function applyUserPurge(
    sourcePath: string,
    userId: string,
    options: UserCleanupApplyOptions,
): Promise<UserPurgeResult | null> {
    const now = options.now ?? new Date()
    const database = openWritableConnection(sourcePath)
    let filePaths: Array<string | null> = []
    let result: UserPurgeResult | null = null
    try {
        const reader = createDatabaseReader(database)
        assertUserCleanupSchema(reader)
        const params: UserInventorySqlParam[] = [{ id: userId, email: '' }]
        const transaction = database.transaction((): UserPurgeResult | null => {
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
            filePaths = collectPurgeFilePaths(reader, user.id, options)
            const counts = emptyPurgeCounts()
            for (const operation of purgeOperations()) {
                counts[operation.key as keyof UserPurgeCounts] = Number(database.prepare(operation.writeSql).run(...params).changes)
            }
            counts.verifications = deleteVerificationRows(database, reader, user.id, user.email)
            writeCleanupAudit(database, 'user_purge', user.id, counts, now)
            return {
                action: 'purge',
                applied: true,
                target: targetOf(user),
                before: { disabled: user.disabled, sessions: user.sessions.total },
                changed: true,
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
