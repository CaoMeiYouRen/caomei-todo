import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { ListMemberDto } from '../../../shared/types/lists'
import type { UpdateListMemberInput } from '../../../shared/validation/lists'
import { logChange } from '../sync/change-log'
import { safeRecord } from '../ai/audit'
import { assertListRole, isListRole } from './permissions'
import { getList } from './index'

interface MemberRow {
    principal_id: string
    role: string
    created_at: string
    name: string | null
    email: string | null
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

function mapMember(row: MemberRow, includeEmail = true): ListMemberDto {
    return {
        userId: row.principal_id,
        name: row.name,
        email: includeEmail ? row.email : null,
        role: isListRole(row.role) ? row.role : 'viewer',
        createdAt: row.created_at,
    }
}

async function assertOwnedList(dataSource: DataSource, actorId: string, listId: string): Promise<void> {
    await assertListRole(dataSource, actorId, listId, 'owner')
}

/**
 * 成员列表：所有成员可见（用于列表头共享标识），owner 在前。
 */
export async function listListMembers(
    dataSource: DataSource,
    actorId: string,
    listId: string,
): Promise<ListMemberDto[]> {
    const role = await assertListRole(dataSource, actorId, listId, 'viewer')
    const canSeeEmail = role === 'owner'
    const rows: MemberRow[] = await dataSource.query(
        `SELECT m.principal_id, m.role, m.created_at, u.name, u.email
         FROM list_members m
         LEFT JOIN "user" u ON u.id = m.principal_id
         WHERE m.list_id = ? AND m.principal_type = 'user' AND m.deleted_at IS NULL
         ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, m.created_at ASC`,
        [listId],
    )
    return rows.map((row) => mapMember(row, canSeeEmail))
}

async function logListUpdate(dataSource: DataSource, actorId: string, listId: string): Promise<void> {
    const list = await getList(dataSource, actorId, listId)
    await logChange(dataSource, {
        entity: 'list',
        entityId: listId,
        op: 'update',
        actorId,
        payload: list,
    })
}

/**
 * 调整成员角色；owner 不可变更、不可被授予 owner。
 */
export async function updateListMemberRole(
    dataSource: DataSource,
    actorId: string,
    listId: string,
    memberId: string,
    input: UpdateListMemberInput,
): Promise<ListMemberDto> {
    await assertOwnedList(dataSource, actorId, listId)
    if (input.role !== 'editor' && input.role !== 'viewer') {
        badRequest('成员角色只能是 editor 或 viewer')
    }
    const listRows: Array<{ owner_id: string }> = await dataSource.query(
        'SELECT owner_id FROM lists WHERE id = ? AND deleted_at IS NULL',
        [listId],
    )
    if (listRows[0]?.owner_id === memberId) {
        badRequest('不能修改列表拥有者的角色')
    }
    const before: Array<{ role: string }> = await dataSource.query(
        `SELECT role FROM list_members
         WHERE list_id = ? AND principal_type = 'user' AND principal_id = ? AND deleted_at IS NULL`,
        [listId, memberId],
    )
    if (!before[0]) {
        notFound('成员不存在')
    }
    const updated: Array<{ principal_id: string }> = await dataSource.query(
        `UPDATE list_members SET role = ?, updated_at = ?
         WHERE list_id = ? AND principal_type = 'user' AND principal_id = ? AND deleted_at IS NULL
         RETURNING principal_id`,
        [input.role, nowIso(), listId, memberId],
    )
    if (!updated[0]) {
        notFound('成员不存在')
    }
    await logListUpdate(dataSource, actorId, listId)
    await safeRecord(dataSource, {
        actorType: 'user',
        actorId,
        action: 'list_member_update',
        entity: 'list',
        entityId: listId,
        meta: { listId, targetUserId: memberId, from: before[0].role, to: input.role },
    })
    const rows: MemberRow[] = await dataSource.query(
        `SELECT m.principal_id, m.role, m.created_at, u.name, u.email
         FROM list_members m LEFT JOIN "user" u ON u.id = m.principal_id
         WHERE m.list_id = ? AND m.principal_type = 'user' AND m.principal_id = ?`,
        [listId, memberId],
    )
    return mapMember(rows[0]!)
}

/**
 * 移除成员（软删除）；owner 不可移除，重新邀请可复用原行。
 */
export async function removeListMember(
    dataSource: DataSource,
    actorId: string,
    listId: string,
    memberId: string,
): Promise<void> {
    await assertOwnedList(dataSource, actorId, listId)
    const listRows: Array<{ owner_id: string }> = await dataSource.query(
        'SELECT owner_id FROM lists WHERE id = ? AND deleted_at IS NULL',
        [listId],
    )
    if (listRows[0]?.owner_id === memberId) {
        badRequest('不能移除列表拥有者')
    }
    const before: Array<{ role: string }> = await dataSource.query(
        `SELECT role FROM list_members
         WHERE list_id = ? AND principal_type = 'user' AND principal_id = ? AND deleted_at IS NULL`,
        [listId, memberId],
    )
    if (!before[0]) {
        notFound('成员不存在')
    }
    const now = nowIso()
    const assignedTasks = await dataSource.transaction(async (manager) => {
        const removed: Array<{ principal_id: string }> = await manager.query(
            `UPDATE list_members SET deleted_at = ?, updated_at = ?
             WHERE list_id = ? AND principal_type = 'user' AND principal_id = ? AND deleted_at IS NULL
             RETURNING principal_id`,
            [now, now, listId, memberId],
        )
        if (!removed[0]) {
            notFound('成员不存在')
        }
        const affected: Array<{ id: string }> = await manager.query(
            `SELECT id FROM tasks
             WHERE list_id = ? AND assignee_type = 'user' AND assignee_id = ?`,
            [listId, memberId],
        )
        if (affected.length > 0) {
            await manager.query(
                `UPDATE tasks SET assignee_type = NULL, assignee_id = NULL, updated_at = ?, version = version + 1
                 WHERE list_id = ? AND assignee_type = 'user' AND assignee_id = ?`,
                [now, listId, memberId],
            )
        }
        return affected
    })
    for (const task of assignedTasks) {
        await logChange(dataSource, {
            entity: 'task',
            entityId: task.id,
            op: 'update',
            actorId,
        })
    }
    await logListUpdate(dataSource, actorId, listId)
    await safeRecord(dataSource, {
        actorType: 'user',
        actorId,
        action: 'list_member_remove',
        entity: 'list',
        entityId: listId,
        meta: { listId, targetUserId: memberId, role: before[0].role },
    })
}
