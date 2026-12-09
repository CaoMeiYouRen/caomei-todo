import { createError } from 'h3'
import type { DataSource, EntityManager } from 'typeorm'
import type { CreateListGroupInput, CreateListInput, UpdateListGroupInput, UpdateListInput } from '../../../shared/validation/lists'
import type { ListSortMode, ListsResponse, TodoListGroup, TodoListSummary } from '../../../shared/types/lists'
import { uuidv7 } from '../../utils/id'
import { logChange } from '../sync/change-log'
import { addListOwnerMember, assertListRole, effectiveListRole } from './permissions'
import { visibleListParams, visibleListSql } from './access'

const DEFAULT_LIST_NAME = '任务'
const SORT_STEP = 1024

interface ListRow {
    id: string
    owner_id: string
    member_role: string | null
    member_count: number
    name: string
    color: string | null
    icon: string | null
    group_id: string | null
    sort_order: number
    sort_mode: string
    background_key: string | null
    version: number
    total_tasks: number
    incomplete_tasks: number
}

interface GroupRow {
    id: string
    name: string
    sort_order: number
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

async function nextSortOrder(manager: EntityManager | DataSource, table: 'lists' | 'list_groups', ownerId: string): Promise<number> {
    const rows: Array<{ max_order: number | null }> = await manager.query(
        `SELECT MAX(sort_order) AS max_order FROM ${table} WHERE owner_id = ?`,
        [ownerId],
    )
    const maxOrder = Number(rows[0]?.max_order ?? 0)
    return maxOrder + SORT_STEP
}

/**
 * 首次访问时为该用户创建默认“任务”列表。
 *
 * 以“历史上是否存在过列表”为准：用户主动清空列表后不再自动重建。
 */
export async function ensureDefaultList(dataSource: DataSource, ownerId: string): Promise<void> {
    await dataSource.transaction(async (manager) => {
        const rows: Array<{ count: number }> = await manager.query(
            'SELECT COUNT(*) AS count FROM lists WHERE owner_id = ?',
            [ownerId],
        )
        if (Number(rows[0]?.count ?? 0) > 0) {
            return
        }
        const now = nowIso()
        const listId = uuidv7()
        await manager.query(
            `INSERT INTO lists (id, owner_id, group_id, name, color, icon, sort_order, version, created_at, updated_at, deleted_at)
             VALUES (?, ?, NULL, ?, NULL, NULL, ?, 0, ?, ?, NULL)`,
            [listId, ownerId, DEFAULT_LIST_NAME, SORT_STEP, now, now],
        )
        await addListOwnerMember(manager, listId, ownerId)
    })
}

function mapList(row: ListRow, viewerId?: string): TodoListSummary {
    const role = viewerId === undefined
        ? 'owner'
        : effectiveListRole(row.owner_id, row.member_role, viewerId) ?? 'viewer'
    return {
        id: row.id,
        name: row.name,
        role,
        memberCount: Number(row.member_count ?? 0),
        color: row.color,
        icon: row.icon,
        // 共享列表沿用 owner 的分组名会泄露他人分组；非 owner 一律按未分组展示。
        groupId: viewerId === undefined || row.owner_id === viewerId ? (row.group_id ?? null) : null,
        sortOrder: Number(row.sort_order),
        sortMode: (row.sort_mode as ListSortMode) ?? 'manual',
        backgroundKey: row.background_key ?? null,
        version: Number(row.version),
        totalTasks: Number(row.total_tasks),
        incompleteTasks: Number(row.incomplete_tasks),
    }
}

function mapGroup(row: GroupRow): TodoListGroup {
    return {
        id: row.id,
        name: row.name,
        sortOrder: Number(row.sort_order),
    }
}

async function selectLists(dataSource: DataSource, ownerId: string, ownedOnly = false): Promise<TodoListSummary[]> {
    const rows: ListRow[] = await dataSource.query(
        `SELECT l.id, l.owner_id, m.role AS member_role, l.name, l.color, l.icon, l.group_id, l.sort_order, l.sort_mode, l.background_key, l.version,
                (SELECT COUNT(*) FROM list_members lm
                  WHERE lm.list_id = l.id AND lm.principal_type = 'user' AND lm.deleted_at IS NULL) AS member_count,
                (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.deleted_at IS NULL) AS total_tasks,
                (SELECT COUNT(*) FROM tasks t
                  WHERE t.list_id = l.id AND t.deleted_at IS NULL AND t.status NOT IN ('done', 'cancelled')) AS incomplete_tasks
         FROM lists l
         LEFT JOIN list_members m
             ON m.list_id = l.id AND m.principal_type = 'user' AND m.principal_id = ? AND m.deleted_at IS NULL
         WHERE ${ownedOnly ? 'l.owner_id = ?' : visibleListSql('l')} AND l.deleted_at IS NULL
         ORDER BY l.sort_order ASC, l.created_at ASC`,
        ownedOnly ? [ownerId, ownerId] : [ownerId, ...visibleListParams(ownerId)],
    )
    return rows.map((row) => mapList(row, ownerId))
}

async function selectGroups(dataSource: DataSource, ownerId: string): Promise<TodoListGroup[]> {
    const rows: GroupRow[] = await dataSource.query(
        `SELECT id, name, sort_order FROM list_groups
         WHERE owner_id = ? AND deleted_at IS NULL
         ORDER BY sort_order ASC, created_at ASC`,
        [ownerId],
    )
    return rows.map(mapGroup)
}

/**
 * 列表 + 分组快照；侧栏与列表页共用。
 */
export async function listLists(
    dataSource: DataSource,
    ownerId: string,
    options: { ownedOnly?: boolean } = {},
): Promise<ListsResponse> {
    await ensureDefaultList(dataSource, ownerId)
    const [groups, lists] = await Promise.all([
        selectGroups(dataSource, ownerId),
        selectLists(dataSource, ownerId, options.ownedOnly === true),
    ])
    return { groups, lists }
}

export async function getList(dataSource: DataSource, userId: string, listId: string): Promise<TodoListSummary> {
    const role = await assertListRole(dataSource, userId, listId, 'viewer')
    const rows: ListRow[] = await dataSource.query(
        `SELECT l.id, l.owner_id, ? AS member_role, l.name, l.color, l.icon, l.group_id, l.sort_order, l.sort_mode, l.background_key, l.version,
                (SELECT COUNT(*) FROM list_members lm
                  WHERE lm.list_id = l.id AND lm.principal_type = 'user' AND lm.deleted_at IS NULL) AS member_count,
                (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.deleted_at IS NULL) AS total_tasks,
                (SELECT COUNT(*) FROM tasks t
                  WHERE t.list_id = l.id AND t.deleted_at IS NULL AND t.status NOT IN ('done', 'cancelled')) AS incomplete_tasks
         FROM lists l
         WHERE l.id = ? AND l.deleted_at IS NULL`,
        [role, listId],
    )
    const row = rows[0]
    if (!row) {
        notFound('列表不存在')
    }
    return mapList(row, userId)
}

async function assertGroupOwned(manager: EntityManager | DataSource, ownerId: string, groupId: string): Promise<void> {
    const rows: Array<{ id: string }> = await manager.query(
        'SELECT id FROM list_groups WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [groupId, ownerId],
    )
    if (!rows[0]) {
        badRequest('分组不存在')
    }
}

export async function createList(dataSource: DataSource, ownerId: string, input: CreateListInput): Promise<TodoListSummary> {
    if (input.groupId) {
        await assertGroupOwned(dataSource, ownerId, input.groupId)
    }
    const id = uuidv7()
    const now = nowIso()
    const sortOrder = await nextSortOrder(dataSource, 'lists', ownerId)
    await dataSource.query(
        `INSERT INTO lists (id, owner_id, group_id, name, color, icon, sort_order, sort_mode, version, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', 0, ?, ?, NULL)`,
        [id, ownerId, input.groupId ?? null, input.name, input.color ?? null, input.icon ?? null, sortOrder, now, now],
    )
    await addListOwnerMember(dataSource, id, ownerId)
    const created = await getList(dataSource, ownerId, id)
    await logChange(dataSource, {
        entity: 'list',
        entityId: id,
        op: 'create',
        actorId: ownerId,
        payload: created,
    })
    return created
}

export async function updateList(
    dataSource: DataSource,
    ownerId: string,
    listId: string,
    input: UpdateListInput,
): Promise<TodoListSummary> {
    await assertListRole(dataSource, ownerId, listId, 'owner')
    if (input.groupId) {
        await assertGroupOwned(dataSource, ownerId, input.groupId)
    }
    const fields: string[] = []
    const values: unknown[] = []
    const assign = (column: string, value: unknown): void => {
        fields.push(`${column} = ?`)
        values.push(value)
    }
    if (input.name !== undefined) {
        assign('name', input.name)
    }
    if (input.color !== undefined) {
        assign('color', input.color)
    }
    if (input.icon !== undefined) {
        assign('icon', input.icon)
    }
    if (input.groupId !== undefined) {
        assign('group_id', input.groupId)
    }
    if (input.sortOrder !== undefined) {
        assign('sort_order', input.sortOrder)
    }
    if (input.sortMode !== undefined) {
        assign('sort_mode', input.sortMode)
    }
    assign('updated_at', nowIso())
    fields.push('version = version + 1')
    values.push(listId, ownerId)
    await dataSource.query(
        `UPDATE lists SET ${fields.join(', ')} WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
        values,
    )
    const updated = await getList(dataSource, ownerId, listId)
    await logChange(dataSource, {
        entity: 'list',
        entityId: listId,
        op: 'update',
        actorId: ownerId,
        payload: updated,
    })
    return updated
}

export async function deleteList(dataSource: DataSource, ownerId: string, listId: string): Promise<void> {
    await assertListRole(dataSource, ownerId, listId, 'owner')
    const now = nowIso()
    await dataSource.query(
        `UPDATE lists SET deleted_at = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
        [now, now, listId, ownerId],
    )
    await logChange(dataSource, {
        entity: 'list',
        entityId: listId,
        op: 'delete',
        actorId: ownerId,
    })
}

export async function restoreList(dataSource: DataSource, ownerId: string, listId: string): Promise<TodoListSummary> {
    const rows: Array<{ owner_id: string }> = await dataSource.query(
        'SELECT owner_id FROM lists WHERE id = ? AND deleted_at IS NOT NULL',
        [listId],
    )
    if (rows[0]?.owner_id !== ownerId) {
        notFound('可恢复的列表不存在')
    }
    const now = nowIso()
    const result: Array<{ id: string }> = await dataSource.query(
        `UPDATE lists SET deleted_at = NULL, updated_at = ?, version = version + 1
         WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL
         RETURNING id`,
        [now, listId, ownerId],
    )
    if (!result[0]) {
        notFound('可恢复的列表不存在')
    }
    const restored = await getList(dataSource, ownerId, listId)
    await logChange(dataSource, {
        entity: 'list',
        entityId: listId,
        op: 'restore',
        actorId: ownerId,
        payload: restored,
    })
    return restored
}

export async function createListGroup(
    dataSource: DataSource,
    ownerId: string,
    input: CreateListGroupInput,
): Promise<TodoListGroup> {
    const id = uuidv7()
    const now = nowIso()
    const sortOrder = await nextSortOrder(dataSource, 'list_groups', ownerId)
    await dataSource.query(
        `INSERT INTO list_groups (id, owner_id, name, sort_order, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        [id, ownerId, input.name, sortOrder, now, now],
    )
    const created = { id, name: input.name, sortOrder }
    await logChange(dataSource, {
        entity: 'list_group',
        entityId: id,
        op: 'create',
        actorId: ownerId,
        payload: created,
    })
    return created
}

export async function updateListGroup(
    dataSource: DataSource,
    ownerId: string,
    groupId: string,
    input: UpdateListGroupInput,
): Promise<TodoListGroup> {
    const rows: GroupRow[] = await dataSource.query(
        'SELECT id, name, sort_order FROM list_groups WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [groupId, ownerId],
    )
    const existing = rows[0]
    if (!existing) {
        notFound('分组不存在')
    }
    const fields: string[] = []
    const values: unknown[] = []
    if (input.name !== undefined) {
        fields.push('name = ?')
        values.push(input.name)
    }
    if (input.sortOrder !== undefined) {
        fields.push('sort_order = ?')
        values.push(input.sortOrder)
    }
    fields.push('updated_at = ?')
    values.push(nowIso(), groupId, ownerId)
    await dataSource.query(
        `UPDATE list_groups SET ${fields.join(', ')} WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
        values,
    )
    const updated = {
        id: groupId,
        name: input.name ?? existing.name,
        sortOrder: input.sortOrder ?? Number(existing.sort_order),
    }
    await logChange(dataSource, {
        entity: 'list_group',
        entityId: groupId,
        op: 'update',
        actorId: ownerId,
        payload: updated,
    })
    return updated
}

/**
 * 删除分组只断开归属，列表本身保留并回到未分组区。
 */
export async function deleteListGroup(dataSource: DataSource, ownerId: string, groupId: string): Promise<void> {
    await dataSource.transaction(async (manager) => {
        const rows: Array<{ id: string }> = await manager.query(
            'SELECT id FROM list_groups WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
            [groupId, ownerId],
        )
        if (!rows[0]) {
            notFound('分组不存在')
        }
        const now = nowIso()
        await manager.query(
            `UPDATE lists SET group_id = NULL, updated_at = ?, version = version + 1
             WHERE group_id = ? AND owner_id = ? AND deleted_at IS NULL`,
            [now, groupId, ownerId],
        )
        await manager.query(
            `UPDATE list_groups SET deleted_at = ?, updated_at = ? WHERE id = ? AND owner_id = ?`,
            [now, now, groupId, ownerId],
        )
        await logChange(manager, {
            entity: 'list_group',
            entityId: groupId,
            op: 'delete',
            actorId: ownerId,
        })
    })
}
