import { createError } from 'h3'
import type { DataSource, EntityManager } from 'typeorm'
import type { ListRole, ListShareRole } from '../../../shared/types/lists'

/** 角色从低到高；双向比较用它，避免各 service 各写一套判断。 */
const ROLE_RANK: Record<ListRole, number> = {
    viewer: 1,
    editor: 2,
    owner: 3,
}

export const isListRole = (value: unknown): value is ListRole => typeof value === 'string' && Object.hasOwn(ROLE_RANK, value)

/**
 * 由列表 owner_id 与成员行角色推导有效角色；成员行的 owner 角色不授予权限。
 */
export function effectiveListRole(ownerId: string, memberRole: unknown, userId: string): ListRole | null {
    if (ownerId === userId) {
        return 'owner'
    }
    if (memberRole === 'owner') {
        return null
    }
    return isListRole(memberRole) ? memberRole : null
}

interface ListRoleRow {
    owner_id: string
    role: string | null
}

function nowIso(): string {
    return new Date().toISOString()
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function forbidden(message: string): never {
    throw createError({ statusCode: 403, statusMessage: message })
}

export function roleSatisfies(role: ListRole, required: ListRole): boolean {
    return ROLE_RANK[role] >= ROLE_RANK[required]
}

/**
 * 解析用户在某一列表的角色；列表不存在、已删除或用户不是成员时返回 null。
 *
 * owner 以 `lists.owner_id` 为准，成员行的 owner 记录只用于展示与回填。
 */
export async function resolveListRole(
    manager: DataSource | EntityManager,
    userId: string,
    listId: string,
): Promise<ListRole | null> {
    const rows: ListRoleRow[] = await manager.query(
        `SELECT l.owner_id, m.role
         FROM lists l
         LEFT JOIN list_members m
             ON m.list_id = l.id AND m.principal_type = 'user' AND m.principal_id = ? AND m.deleted_at IS NULL
         WHERE l.id = ? AND l.deleted_at IS NULL`,
        [userId, listId],
    )
    const row = rows[0]
    if (!row) {
        return null
    }
    if (row.owner_id === userId) {
        return 'owner'
    }
    // 成员行的 owner 角色不是权威来源：只有 lists.owner_id 能授予 owner。
    if (row.role === 'owner') {
        return null
    }
    return isListRole(row.role) ? row.role : null
}

/**
 * 断言用户至少具备所需角色：不存在 / 非成员 404，角色不足 403。
 *
 * 非成员统一按 404 处理，避免泄露列表是否存在。
 */
export async function assertListRole(
    manager: DataSource | EntityManager,
    userId: string,
    listId: string,
    required: ListRole,
): Promise<ListRole> {
    const role = await resolveListRole(manager, userId, listId)
    if (!role) {
        notFound('列表不存在')
    }
    if (!roleSatisfies(role, required)) {
        forbidden('没有权限操作该列表')
    }
    return role
}

/**
 * 写入或恢复一名共享成员；已软删除的成员重新加入时复用原行并更新角色。
 *
 * 只接受 editor / viewer：owner 由 `addListOwnerMember` 单独维护，避免成员行伪造 owner。
 */
export async function addListMember(
    manager: DataSource | EntityManager,
    listId: string,
    userId: string,
    role: ListShareRole,
): Promise<void> {
    if (role !== 'editor' && role !== 'viewer') {
        throw new Error('共享成员角色只能是 editor 或 viewer')
    }
    await upsertMember(manager, listId, userId, role)
}

/**
 * 写入或恢复列表创建者的 owner 成员行；仅由列表创建流程调用。
 */
export async function addListOwnerMember(
    manager: DataSource | EntityManager,
    listId: string,
    ownerId: string,
): Promise<void> {
    await upsertMember(manager, listId, ownerId, 'owner')
}

async function upsertMember(
    manager: DataSource | EntityManager,
    listId: string,
    userId: string,
    role: ListRole,
): Promise<void> {
    const now = nowIso()
    const updated: Array<{ list_id: string }> = await manager.query(
        `UPDATE list_members SET role = ?, updated_at = ?, deleted_at = NULL
         WHERE list_id = ? AND principal_type = 'user' AND principal_id = ?
         RETURNING list_id`,
        [role, now, listId, userId],
    )
    if (updated[0]) {
        return
    }
    try {
        await manager.query(
            `INSERT INTO list_members (list_id, principal_type, principal_id, role, created_at, updated_at, deleted_at)
             VALUES (?, 'user', ?, ?, ?, ?, NULL)`,
            [listId, userId, role, now, now],
        )
    } catch (error) {
        // 并发兑换同一列表的不同邀请码时，另一请求可能已插入；重试更新，仍失败则抛出原错误。
        const retried: Array<{ list_id: string }> = await manager.query(
            `UPDATE list_members SET role = ?, updated_at = ?, deleted_at = NULL
             WHERE list_id = ? AND principal_type = 'user' AND principal_id = ?
             RETURNING list_id`,
            [role, now, listId, userId],
        )
        if (!retried[0]) {
            throw error
        }
    }
}
