import { createError } from 'h3'
import type { DataSource, EntityManager } from 'typeorm'
import type { ListRole } from '../../../shared/types/lists'
import type { TaskRow } from '../tasks'
import { assertListRole, effectiveListRole, roleSatisfies } from './permissions'

type Manager = DataSource | EntityManager

export interface TaskAccess {
    task: TaskRow
    listId: string
    role: ListRole
}

export interface StepAccess {
    stepId: string
    taskId: string
    title: string
    done: boolean | number
    sortOrder: number
    role: ListRole
}

interface TaskAccessRow extends TaskRow {
    owner_id: string
    member_role: string | null
}

interface StepAccessRow {
    id: string
    task_id: string
    title: string
    done: boolean | number
    sort_order: number
    owner_id: string
    member_role: string | null
}

/**
 * “用户可见列表”的 SQL 片段：列表 owner 或未移除的成员。
 *
 * 使用方必须按出现顺序传入 `[userId, userId]` 参数。
 */
export function visibleListSql(alias = 'l'): string {
    return `(${alias}.owner_id = ? OR EXISTS (
        SELECT 1 FROM list_members im
        WHERE im.list_id = ${alias}.id AND im.principal_type = 'user'
          AND im.principal_id = ? AND im.deleted_at IS NULL
    ))`
}

/**
 * “可写列表”的 SQL 片段：owner 或 editor 成员；viewer 不算。
 *
 * 使用方必须按出现顺序传入 `[userId, userId]` 参数。
 */
export function editorListSql(alias = 'l'): string {
    return `(${alias}.owner_id = ? OR EXISTS (
        SELECT 1 FROM list_members im
        WHERE im.list_id = ${alias}.id AND im.principal_type = 'user'
          AND im.principal_id = ? AND im.role = 'editor' AND im.deleted_at IS NULL
    ))`
}

/** 与 `visibleListSql` 配套的两个参数。 */
export function visibleListParams(userId: string): [string, string] {
    return [userId, userId]
}

/** 与 `editorListSql` 配套的两个参数。 */
export function editorListParams(userId: string): [string, string] {
    return [userId, userId]
}

export async function assertListAccess(
    manager: Manager,
    userId: string,
    listId: string,
    required: ListRole,
): Promise<ListRole> {
    return assertListRole(manager, userId, listId, required)
}

/**
 * 读取任务并断言角色；非成员与不存在统一 404，角色不足 403。
 */
export async function getTaskAccess(
    manager: Manager,
    userId: string,
    taskId: string,
    required: ListRole,
    options: { includeDeleted?: boolean } = {},
): Promise<TaskAccess> {
    const deletedCondition = options.includeDeleted ? '' : 'AND t.deleted_at IS NULL'
    const rows: TaskAccessRow[] = await manager.query(
        `SELECT t.*, l.owner_id AS owner_id, m.role AS member_role
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         LEFT JOIN list_members m
             ON m.list_id = l.id AND m.principal_type = 'user' AND m.principal_id = ? AND m.deleted_at IS NULL
         WHERE t.id = ? AND l.deleted_at IS NULL ${deletedCondition}`,
        [userId, taskId],
    )
    const row = rows[0]
    if (!row) {
        notFound('任务不存在')
    }
    const role = effectiveListRole(row.owner_id, row.member_role, userId)
    if (!role) {
        notFound('任务不存在')
    }
    if (!roleSatisfies(role, required)) {
        forbidden('没有权限操作该任务')
    }
    return { task: row, listId: row.list_id, role }
}

/**
 * 读取步骤并断言其所属任务的角色。
 */
export async function getStepAccess(
    manager: Manager,
    userId: string,
    stepId: string,
    required: ListRole,
): Promise<StepAccess> {
    const rows: StepAccessRow[] = await manager.query(
        `SELECT s.id, s.task_id, s.title, s.done, s.sort_order, l.owner_id AS owner_id, m.role AS member_role
         FROM task_steps s
         JOIN tasks t ON t.id = s.task_id
         JOIN lists l ON l.id = t.list_id
         LEFT JOIN list_members m
             ON m.list_id = l.id AND m.principal_type = 'user' AND m.principal_id = ? AND m.deleted_at IS NULL
         WHERE s.id = ? AND s.deleted_at IS NULL AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [userId, stepId],
    )
    const row = rows[0]
    if (!row) {
        notFound('步骤不存在')
    }
    const role = effectiveListRole(row.owner_id, row.member_role, userId)
    if (!role) {
        notFound('步骤不存在')
    }
    if (!roleSatisfies(role, required)) {
        forbidden('没有权限操作该步骤')
    }
    return { stepId: row.id, taskId: row.task_id, title: row.title, done: row.done, sortOrder: Number(row.sort_order), role }
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function forbidden(message: string): never {
    throw createError({ statusCode: 403, statusMessage: message })
}
