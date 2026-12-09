import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { CreateStepInput, CreateTaskInput, UpdateStepInput, UpdateTaskInput } from '../../../shared/validation/tasks'
import type { TaskDto, TaskStepDto, TaskStatus } from '../../../shared/types/tasks'
import type { TagDto } from '../../../shared/types/tags'
import { uuidv7 } from '../../utils/id'
import { listTagsForTasks } from '../tags'
import { logChange } from '../sync/change-log'
import { recordShareTaskEvent } from '../share-notifications'
import { recordTaskActivity } from '../lists/activity'
import { getTaskInsertPosition } from '../preferences'
import { assertListAccess, getStepAccess, getTaskAccess } from '../lists/access'
import { resolveListRole } from '../lists/permissions'
import { materializeRemindersForTask } from '../reminders/materialize'
import {
    firstOccurrence,
    isValidRRule,
    isValidTimeZone,
    nextOccurrence,
} from '../../../shared/recurrence'

const SORT_STEP = 1024

export interface TaskRow {
    id: string
    list_id: string
    title: string
    notes: string | null
    status: TaskStatus
    importance: number
    due_at: string | null
    due_tz: string | null
    scheduled_start: string | null
    scheduled_end: string | null
    my_day_on: string | null
    rrule: string | null
    rrule_dtstart: string | null
    tz: string | null
    next_occurrence_at: string | null
    sort_order: number
    version: number
    created_at: string
    updated_at: string
    completed_at: string | null
    assignee_type: string | null
    assignee_id: string | null
    deleted_at: string | null
}

interface StepRow {
    id: string
    task_id: string
    title: string
    done: boolean | number
    sort_order: number
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

function toTimestamp(value: string | null | undefined): string | null {
    if (value === null || value === undefined) {
        return null
    }
    return new Date(value).toISOString()
}

function mapStep(row: StepRow): TaskStepDto {
    return {
        id: row.id,
        title: row.title,
        done: Boolean(row.done),
        sortOrder: Number(row.sort_order),
    }
}

function mapAssigneeType(value: string | null): 'user' | 'agent' | null {
    if (value === 'user' || value === 'agent') {
        return value
    }
    return null
}

export function mapTask(row: TaskRow, steps: TaskStepDto[], tags: TagDto[] = []): TaskDto {
    return {
        id: row.id,
        listId: row.list_id,
        title: row.title,
        notes: row.notes,
        status: row.status,
        importance: Number(row.importance),
        dueAt: row.due_at,
        dueTz: row.due_tz,
        scheduledStart: row.scheduled_start,
        scheduledEnd: row.scheduled_end,
        myDayOn: row.my_day_on,
        rrule: row.rrule,
        rruleDtstart: row.rrule_dtstart,
        tz: row.tz,
        nextOccurrenceAt: row.next_occurrence_at,
        sortOrder: Number(row.sort_order),
        version: Number(row.version),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        completedAt: row.completed_at,
        assigneeType: mapAssigneeType(row.assignee_type),
        assigneeId: row.assignee_id ?? null,
        steps,
        tags,
    }
}

/** 去掉仅用于 UI 的查看者角色，避免泄漏到导出 / 同步载荷。 */
export function withoutTaskRole(task: TaskDto): TaskDto {
    const clone: TaskDto = { ...task }
    delete clone.role
    return clone
}

export async function listStepsForTasks(dataSource: DataSource, taskIds: string[]): Promise<Map<string, TaskStepDto[]>> {
    const map = new Map<string, TaskStepDto[]>()
    if (taskIds.length === 0) {
        return map
    }
    const placeholders = taskIds.map(() => '?').join(', ')
    const rows: StepRow[] = await dataSource.query(
        `SELECT id, task_id, title, done, sort_order FROM task_steps
         WHERE task_id IN (${placeholders}) AND deleted_at IS NULL
         ORDER BY sort_order ASC, created_at ASC`,
        taskIds,
    )
    for (const row of rows) {
        const steps = map.get(row.task_id) ?? []
        steps.push(mapStep(row))
        map.set(row.task_id, steps)
    }
    return map
}

function taskOrder(mode: string): string {
    switch (mode) {
        case 'due':
            return '(t.due_at IS NULL) ASC, t.due_at ASC, t.sort_order ASC'
        case 'importance':
            return 't.importance DESC, t.sort_order ASC, t.created_at ASC'
        case 'alpha':
            return 't.title ASC, t.created_at ASC'
        case 'created':
            return 't.created_at DESC, t.sort_order ASC'
        default:
            return 't.sort_order ASC, t.created_at ASC'
    }
}

/**
 * 列表内任务（含未删除步骤）；已完成与未完成都由调用方按 status 分组。
 */
export async function listTasks(dataSource: DataSource, userId: string, listId: string): Promise<TaskDto[]> {
    const role = await assertListAccess(dataSource, userId, listId, 'viewer')
    const modeRows: Array<{ sort_mode: string }> = await dataSource.query(
        'SELECT sort_mode FROM lists WHERE id = ? AND deleted_at IS NULL',
        [listId],
    )
    const rows: TaskRow[] = await dataSource.query(
        `SELECT t.* FROM tasks t
         WHERE t.list_id = ? AND t.deleted_at IS NULL
         ORDER BY ${taskOrder(modeRows[0]?.sort_mode ?? 'manual')}`,
        [listId],
    )
    const [steps, tags] = await Promise.all([
        listStepsForTasks(dataSource, rows.map((row) => row.id)),
        listTagsForTasks(dataSource, rows.map((row) => row.id)),
    ])
    return rows.map((row) => ({ ...mapTask(row, steps.get(row.id) ?? [], tags.get(row.id) ?? []), role }))
}

export async function getTask(dataSource: DataSource, userId: string, taskId: string): Promise<TaskDto> {
    const { task: row, role } = await getTaskAccess(dataSource, userId, taskId, 'viewer')
    const [steps, tags] = await Promise.all([
        listStepsForTasks(dataSource, [row.id]),
        listTagsForTasks(dataSource, [row.id]),
    ])
    return { ...mapTask(row, steps.get(row.id) ?? [], tags.get(row.id) ?? []), role }
}

/**
 * 指派任务给列表成员；userId 为空表示清除指派。
 */
export async function setTaskAssignee(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    assigneeId: string | null,
): Promise<TaskDto> {
    const { task, listId } = await getTaskAccess(dataSource, userId, taskId, 'editor')
    if (task.assignee_type === 'agent') {
        badRequest('AI 指派中的任务不能改为人类指派')
    }
    if (assigneeId !== null) {
        const role = await resolveListRole(dataSource, assigneeId, listId)
        if (!role) {
            badRequest('只能指派给该列表的成员')
        }
    }
    const updatedRows: Array<{ id: string }> = await dataSource.query(
        `UPDATE tasks SET assignee_type = ?, assignee_id = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND deleted_at IS NULL
           AND status <> 'blocked_on_agent'
           AND (assignee_type IS NULL OR assignee_type = 'user')
           AND (? IS NULL OR EXISTS (
               SELECT 1 FROM list_members m
               WHERE m.list_id = tasks.list_id AND m.principal_type = 'user'
                 AND m.principal_id = ? AND m.deleted_at IS NULL
           ))
         RETURNING id`,
        [assigneeId === null ? null : 'user', assigneeId, nowIso(), taskId, assigneeId, assigneeId],
    )
    if (!updatedRows[0]) {
        badRequest('只能指派给该列表的成员')
    }
    const updated = await getTask(dataSource, userId, taskId)
    await logChange(dataSource, {
        entity: 'task',
        entityId: taskId,
        op: 'update',
        actorId: userId,
        payload: withoutTaskRole(updated),
    })
    return updated
}

export async function createTask(
    dataSource: DataSource,
    userId: string,
    listId: string,
    input: CreateTaskInput,
    options: { id?: string } = {},
): Promise<TaskDto> {
    await assertListAccess(dataSource, userId, listId, 'editor')
    if (options.id) {
        const existing: Array<{ id: string }> = await dataSource.query('SELECT id FROM tasks WHERE id = ?', [options.id])
        if (existing[0]) {
            badRequest('任务 ID 已存在')
        }
    }
    const id = options.id ?? uuidv7()
    const now = nowIso()
    // “顶部添加”偏好：开启时插到未完成任务最前，关闭时追加到列表末尾。
    const { addToTop } = await getTaskInsertPosition(dataSource, userId)
    const orderRows: Array<{ edge_order: number | null }> = addToTop
        ? await dataSource.query(
            `SELECT MIN(sort_order) AS edge_order FROM tasks
             WHERE list_id = ? AND deleted_at IS NULL AND status NOT IN ('done', 'cancelled')`,
            [listId],
        )
        : await dataSource.query(
            'SELECT MAX(sort_order) AS edge_order FROM tasks WHERE list_id = ?',
            [listId],
        )
    const edge = Number(orderRows[0]?.edge_order ?? 0)
    const sortOrder = addToTop ? edge - SORT_STEP : edge + SORT_STEP
    const rule = input.rrule?.trim() || null
    let rruleDtstart: string | null = null
    let tz: string | null = null
    let nextOccurrenceAt: string | null = null
    let dueAt = toTimestamp(input.dueAt)
    if (rule) {
        if (!isValidRRule(rule)) {
            badRequest('重复规则无效')
        }
        tz = input.tz ?? 'UTC'
        if (!isValidTimeZone(tz)) {
            badRequest('时区无效')
        }
        rruleDtstart = toTimestamp(input.rruleDtstart) ?? dueAt ?? now
        nextOccurrenceAt = firstOccurrence(rule, rruleDtstart, tz) ?? rruleDtstart
        dueAt ??= nextOccurrenceAt
    }
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz,
                            scheduled_start, scheduled_end, tz, rrule, rrule_dtstart, next_occurrence_at,
                            my_day_on, assignee_type, assignee_id, sort_order, version,
                            created_at, updated_at, completed_at, deleted_at)
         VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 0, ?, ?, NULL, NULL)`,
        [
            id,
            listId,
            input.title,
            input.notes ?? null,
            input.importance ?? 0,
            dueAt,
            input.dueTz ?? null,
            toTimestamp(input.scheduledStart),
            toTimestamp(input.scheduledEnd),
            tz,
            rule,
            rruleDtstart,
            nextOccurrenceAt,
            input.myDayOn ?? null,
            sortOrder,
            now,
            now,
        ],
    )
    const created = await getTask(dataSource, userId, id)
    await logChange(dataSource, {
        entity: 'task',
        entityId: id,
        op: 'create',
        actorId: userId,
        payload: withoutTaskRole(created),
    })
    await materializeRemindersForTask(dataSource, id)
    await recordShareTaskEvent(dataSource, {
        listId,
        taskId: id,
        actorId: userId,
        action: 'create',
    })
    await recordTaskActivity(dataSource, { actorId: userId, listId, taskId: id, action: 'task_create' })
    return created
}

function buildCompletion(existing: TaskRow): { occurrenceAt: string, next: string | null } {
    const zone = existing.tz ?? 'UTC'
    const dtstart = existing.rrule_dtstart ?? existing.due_at ?? nowIso()
    const occurrenceAt = existing.next_occurrence_at ?? existing.due_at ?? nowIso()
    let next: string | null = null
    try {
        next = existing.rrule ? nextOccurrence(existing.rrule, dtstart, zone, occurrenceAt) : null
    } catch {
        next = null
    }
    return { occurrenceAt, next }
}

async function recordOccurrence(
    manager: { query: (sql: string, parameters?: unknown[]) => Promise<unknown> },
    taskId: string,
    occurrenceAt: string,
    state: 'done' | 'skipped',
): Promise<void> {
    const now = nowIso()
    const rows = await manager.query(
        'SELECT id FROM task_occurrences WHERE task_id = ? AND occurrence_at = ?',
        [taskId, occurrenceAt],
    ) as Array<{ id: string }>
    if (rows[0]) {
        await manager.query(
            'UPDATE task_occurrences SET state = ?, resolved_at = ? WHERE id = ?',
            [state, now, rows[0].id],
        )
        return
    }
    await manager.query(
        `INSERT INTO task_occurrences (id, task_id, occurrence_at, state, resolved_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [uuidv7(), taskId, occurrenceAt, state, now, now],
    )
}

export async function skipOccurrence(
    dataSource: DataSource,
    userId: string,
    taskId: string,
): Promise<TaskDto> {
    const { task: existing } = await getTaskAccess(dataSource, userId, taskId, 'editor')
    if (!existing.rrule || !existing.rrule_dtstart) {
        badRequest('任务不是重复任务')
    }
    const completion = buildCompletion(existing)
    const now = nowIso()
    await dataSource.transaction(async (manager) => {
        await recordOccurrence(manager, taskId, completion.occurrenceAt, 'skipped')
        if (completion.next) {
            await manager.query(
                `UPDATE tasks SET status = 'todo', completed_at = NULL, due_at = ?, next_occurrence_at = ?,
                    updated_at = ?, version = version + 1
                 WHERE id = ? AND deleted_at IS NULL`,
                [completion.next, completion.next, now, taskId],
            )
        } else {
            await manager.query(
                `UPDATE tasks SET status = 'done', completed_at = ?, next_occurrence_at = NULL,
                    rrule = NULL, rrule_dtstart = NULL, updated_at = ?, version = version + 1
                 WHERE id = ? AND deleted_at IS NULL`,
                [now, now, taskId],
            )
        }
    })
    const updated = await getTask(dataSource, userId, taskId)
    await logChange(dataSource, {
        entity: 'task',
        entityId: taskId,
        op: 'update',
        actorId: userId,
        payload: withoutTaskRole(updated),
    })
    await materializeRemindersForTask(dataSource, taskId)
    return updated
}

export async function updateTask(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    input: UpdateTaskInput,
): Promise<TaskDto> {
    const { task: existing } = await getTaskAccess(dataSource, userId, taskId, 'editor')
    if (input.listId && input.listId !== existing.list_id) {
        await assertListAccess(dataSource, userId, input.listId, 'editor')
    }

    const completion = input.status === 'done'
        && existing.rrule
        && input.rrule !== null
        ? buildCompletion(existing)
        : null

    const fields: string[] = []
    const values: unknown[] = []
    const assign = (column: string, value: unknown): void => {
        fields.push(`${column} = ?`)
        values.push(value)
    }
    if (input.title !== undefined) {
        assign('title', input.title)
    }
    if (input.notes !== undefined) {
        assign('notes', input.notes)
    }
    if (input.status !== undefined) {
        if (completion) {
            if (completion.next) {
                assign('status', 'todo')
                assign('completed_at', null)
                assign('due_at', completion.next)
                assign('next_occurrence_at', completion.next)
            } else {
                assign('status', 'done')
                assign('completed_at', nowIso())
                assign('next_occurrence_at', null)
                assign('rrule', null)
                assign('rrule_dtstart', null)
            }
        } else {
            assign('status', input.status)
            if (input.status === 'done' && existing.status !== 'done') {
                assign('completed_at', existing.completed_at ?? nowIso())
            } else if (input.status !== 'done') {
                assign('completed_at', null)
            }
        }
    }
    if (input.importance !== undefined) {
        assign('importance', input.importance)
    }
    if (input.dueAt !== undefined) {
        assign('due_at', toTimestamp(input.dueAt))
    }
    if (input.dueTz !== undefined) {
        assign('due_tz', input.dueTz)
    }
    if (input.scheduledStart !== undefined) {
        assign('scheduled_start', toTimestamp(input.scheduledStart))
    }
    if (input.scheduledEnd !== undefined) {
        assign('scheduled_end', toTimestamp(input.scheduledEnd))
    }
    if (input.myDayOn !== undefined) {
        assign('my_day_on', input.myDayOn)
    }
    if (input.sortOrder !== undefined) {
        assign('sort_order', input.sortOrder)
    }
    if (input.listId !== undefined) {
        assign('list_id', input.listId)
        if (input.listId !== existing.list_id && existing.assignee_type === 'user') {
            assign('assignee_type', null)
            assign('assignee_id', null)
        }
    }
    if (input.rrule !== undefined || input.rruleDtstart !== undefined || input.tz !== undefined) {
        const rule = input.rrule === undefined ? existing.rrule : (input.rrule?.trim() || null)
        if (rule) {
            if (!isValidRRule(rule)) {
                badRequest('重复规则无效')
            }
            const zone = input.tz ?? existing.tz ?? 'UTC'
            if (!isValidTimeZone(zone)) {
                badRequest('时区无效')
            }
            const dtstart = toTimestamp(input.rruleDtstart)
                ?? existing.rrule_dtstart
                ?? toTimestamp(input.dueAt)
                ?? existing.due_at
                ?? nowIso()
            const next = firstOccurrence(rule, dtstart, zone)
            assign('rrule', rule)
            assign('rrule_dtstart', dtstart)
            assign('tz', zone)
            assign('next_occurrence_at', next)
            if (input.dueAt === undefined) {
                assign('due_at', next)
            }
        } else {
            assign('rrule', null)
            assign('rrule_dtstart', null)
            assign('next_occurrence_at', null)
        }
    }
    assign('updated_at', nowIso())
    fields.push('version = version + 1')
    values.push(taskId)

    if (completion) {
        await dataSource.transaction(async (manager) => {
            await recordOccurrence(manager, taskId, completion.occurrenceAt, 'done')
            await manager.query(
                `UPDATE tasks SET ${fields.join(', ')} WHERE id = ? AND deleted_at IS NULL`,
                values,
            )
        })
    } else {
        await dataSource.query(
            `UPDATE tasks SET ${fields.join(', ')} WHERE id = ? AND deleted_at IS NULL`,
            values,
        )
    }
    const updated = await getTask(dataSource, userId, taskId)
    if (input.listId !== undefined && input.listId !== existing.list_id) {
        // 旧列表成员需要在离线镜像里移除该任务。
        await logChange(dataSource, {
            entity: 'task',
            entityId: taskId,
            op: 'delete',
            actorId: userId,
            listId: existing.list_id,
        })
    }
    await logChange(dataSource, {
        entity: 'task',
        entityId: taskId,
        op: 'update',
        actorId: userId,
        payload: withoutTaskRole(updated),
    })
    await materializeRemindersForTask(dataSource, taskId)
    if (input.status === 'done' && existing.status !== 'done') {
        await recordShareTaskEvent(dataSource, {
            listId: existing.list_id,
            taskId,
            actorId: userId,
            action: 'complete',
        })
        await recordTaskActivity(dataSource, {
            actorId: userId,
            listId: existing.list_id,
            taskId,
            action: 'task_complete',
        })
    }
    return updated
}

export async function deleteTask(dataSource: DataSource, userId: string, taskId: string): Promise<void> {
    const { listId } = await getTaskAccess(dataSource, userId, taskId, 'editor')
    const now = nowIso()
    await dataSource.query(
        `UPDATE tasks SET deleted_at = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND deleted_at IS NULL`,
        [now, now, taskId],
    )
    await logChange(dataSource, { entity: 'task', entityId: taskId, op: 'delete', actorId: userId })
    await materializeRemindersForTask(dataSource, taskId)
    await recordShareTaskEvent(dataSource, {
        listId,
        taskId,
        actorId: userId,
        action: 'delete',
    })
    await recordTaskActivity(dataSource, { actorId: userId, listId, taskId, action: 'task_delete' })
}

export async function restoreTask(dataSource: DataSource, userId: string, taskId: string): Promise<TaskDto> {
    const { task: row } = await getTaskAccess(dataSource, userId, taskId, 'editor', { includeDeleted: true })
    if (row.deleted_at === null) {
        badRequest('任务未删除')
    }
    const now = nowIso()
    await dataSource.query(
        `UPDATE tasks SET deleted_at = NULL, updated_at = ?, version = version + 1 WHERE id = ?`,
        [now, taskId],
    )
    const restored = await getTask(dataSource, userId, taskId)
    await logChange(dataSource, {
        entity: 'task',
        entityId: taskId,
        op: 'restore',
        actorId: userId,
        payload: withoutTaskRole(restored),
    })
    await materializeRemindersForTask(dataSource, taskId)
    return restored
}

/**
 * 手动排序：按传入顺序重写 sort_order；仅 manual 模式允许。
 */
export async function reorderTasks(
    dataSource: DataSource,
    userId: string,
    listId: string,
    taskIds: string[],
): Promise<void> {
    await assertListAccess(dataSource, userId, listId, 'editor')
    const listRows: Array<{ sort_mode: string }> = await dataSource.query(
        'SELECT sort_mode FROM lists WHERE id = ? AND deleted_at IS NULL',
        [listId],
    )
    if ((listRows[0]?.sort_mode ?? 'manual') !== 'manual') {
        badRequest('仅手动排序模式支持拖拽排序')
    }
    if (new Set(taskIds).size !== taskIds.length) {
        badRequest('任务顺序包含重复项')
    }
    if (taskIds.length === 0) {
        return
    }
    const placeholders = taskIds.map(() => '?').join(', ')
    const rows: Array<{ id: string }> = await dataSource.query(
        `SELECT id FROM tasks WHERE list_id = ? AND deleted_at IS NULL AND id IN (${placeholders})`,
        [listId, ...taskIds],
    )
    if (rows.length !== taskIds.length) {
        badRequest('任务顺序包含不属于该列表的任务')
    }
    const now = nowIso()
    await dataSource.transaction(async (manager) => {
        for (const [index, taskId] of taskIds.entries()) {
            await manager.query(
                `UPDATE tasks SET sort_order = ?, updated_at = ?, version = version + 1
                 WHERE id = ? AND list_id = ?`,
                [(index + 1) * SORT_STEP, now, taskId, listId],
            )
        }
    })
    for (const taskId of taskIds) {
        await logChange(dataSource, { entity: 'task', entityId: taskId, op: 'update', actorId: userId })
    }
}

export async function createStep(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    input: CreateStepInput,
): Promise<TaskStepDto> {
    await getTaskAccess(dataSource, userId, taskId, 'editor')
    const orderRows: Array<{ max_order: number | null }> = await dataSource.query(
        'SELECT MAX(sort_order) AS max_order FROM task_steps WHERE task_id = ? AND deleted_at IS NULL',
        [taskId],
    )
    const sortOrder = Number(orderRows[0]?.max_order ?? 0) + SORT_STEP
    const id = uuidv7()
    const now = nowIso()
    await dataSource.query(
        `INSERT INTO task_steps (id, task_id, title, done, sort_order, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, 0, ?, ?, ?, NULL)`,
        [id, taskId, input.title, sortOrder, now, now],
    )
    const created = { id, title: input.title, done: false, sortOrder }
    await logChange(dataSource, {
        entity: 'step',
        entityId: id,
        op: 'create',
        actorId: userId,
        payload: { ...created, taskId },
    })
    return created
}

export async function updateStep(
    dataSource: DataSource,
    userId: string,
    stepId: string,
    input: UpdateStepInput,
): Promise<TaskStepDto> {
    const existing = await getStepAccess(dataSource, userId, stepId, 'editor')
    const fields: string[] = []
    const values: unknown[] = []
    if (input.title !== undefined) {
        fields.push('title = ?')
        values.push(input.title)
    }
    if (input.done !== undefined) {
        fields.push('done = ?')
        values.push(input.done ? 1 : 0)
    }
    if (input.sortOrder !== undefined) {
        fields.push('sort_order = ?')
        values.push(input.sortOrder)
    }
    fields.push('updated_at = ?')
    values.push(nowIso(), stepId)
    await dataSource.query(
        `UPDATE task_steps SET ${fields.join(', ')} WHERE id = ? AND deleted_at IS NULL`,
        values,
    )
    const updated = {
        id: stepId,
        title: input.title ?? existing.title,
        done: input.done ?? Boolean(existing.done),
        sortOrder: input.sortOrder ?? existing.sortOrder,
    }
    await logChange(dataSource, {
        entity: 'step',
        entityId: stepId,
        op: 'update',
        actorId: userId,
        payload: { ...updated, taskId: existing.taskId },
    })
    return updated
}

export async function deleteStep(dataSource: DataSource, userId: string, stepId: string): Promise<void> {
    await getStepAccess(dataSource, userId, stepId, 'editor')
    const now = nowIso()
    await dataSource.query(
        'UPDATE task_steps SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        [now, now, stepId],
    )
    await logChange(dataSource, { entity: 'step', entityId: stepId, op: 'delete', actorId: userId })
}
