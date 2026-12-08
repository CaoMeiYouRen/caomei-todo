import type { DataSource } from 'typeorm'
import type { ListActivityDto } from '../../../shared/types/lists'
import { safeRecord } from '../ai/audit'
import { assertListRole } from './permissions'

const ACTIVITY_PAGE_LIMIT = 20
const ACTIVITY_PAGE_MAX = 100

export type TaskActivityAction = 'task_create' | 'task_complete' | 'task_delete'

interface ActivityRow {
    id: string
    actor_type: string
    actor_id: string | null
    action: string
    entity: string
    entity_id: string | null
    at: string
    actor_name: string | null
}

export async function isSharedList(dataSource: DataSource, listId: string): Promise<boolean> {
    const rows: Array<{ count: number }> = await dataSource.query(
        `SELECT COUNT(*) AS count FROM list_members
         WHERE list_id = ? AND principal_type = 'user' AND deleted_at IS NULL`,
        [listId],
    )
    return Number(rows[0]?.count ?? 0) > 1
}

/**
 * 记录共享列表里的任务活动；个人列表不记录，避免审计噪音。
 */
export async function recordTaskActivity(
    dataSource: DataSource,
    input: { actorId: string, listId: string, taskId: string, action: TaskActivityAction },
): Promise<void> {
    try {
        if (!await isSharedList(dataSource, input.listId)) {
            return
        }
        await safeRecord(dataSource, {
            actorType: 'user',
            actorId: input.actorId,
            action: input.action,
            entity: 'list',
            entityId: input.listId,
            meta: { taskId: input.taskId },
        })
    } catch (error) {
        console.warn('[activity] 记录失败', error instanceof Error ? error.message : error)
    }
}

/**
 * 共享列表活动时间线：成员变更、邀请与任务创建 / 完成 / 删除；所有成员可读。
 */
export async function listListActivity(
    dataSource: DataSource,
    actorId: string,
    listId: string,
    options: { limit?: number, offset?: number } = {},
): Promise<ListActivityDto[]> {
    await assertListRole(dataSource, actorId, listId, 'viewer')
    const limit = Math.min(Math.max(options.limit ?? ACTIVITY_PAGE_LIMIT, 1), ACTIVITY_PAGE_MAX)
    const offset = Math.max(options.offset ?? 0, 0)
    const rows: ActivityRow[] = await dataSource.query(
        `SELECT a.id, a.actor_type, a.actor_id, a.action, a.entity, a.entity_id, a.at, u.name AS actor_name
         FROM audit_log a
         LEFT JOIN "user" u ON u.id = a.actor_id
         WHERE a.entity = 'list' AND a.entity_id = ?
           AND a.actor_type = 'user'
           AND a.action IN (
               'task_create', 'task_complete', 'task_delete',
               'list_member_update', 'list_member_remove',
               'list_invite_create', 'list_invite_revoke', 'list_invite_redeem'
           )
         ORDER BY a.at DESC, a.id DESC
         LIMIT ? OFFSET ?`,
        [listId, limit, offset],
    )
    return rows.map((row) => ({
        id: row.id,
        actorId: row.actor_id,
        actorName: row.actor_name,
        action: row.action,
        entity: row.entity,
        entityId: row.entity_id,
        at: row.at,
    }))
}
