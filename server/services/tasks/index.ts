import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { CreateStepInput, CreateTaskInput, UpdateStepInput, UpdateTaskInput } from '../../../shared/validation/tasks'
import type { TaskDto, TaskStepDto, TaskStatus } from '../../../shared/types/tasks'
import type { TagDto } from '../../../shared/types/tags'
import { uuidv7 } from '../../utils/id'
import { listTagsForTasks } from '../tags'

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
    next_occurrence_at: string | null
    sort_order: number
    version: number
    created_at: string
    updated_at: string
    completed_at: string | null
    deleted_at: string | null
}

interface StepRow {
    id: string
    task_id: string
    title: string
    done: boolean | number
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
        nextOccurrenceAt: row.next_occurrence_at,
        sortOrder: Number(row.sort_order),
        version: Number(row.version),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        completedAt: row.completed_at,
        steps,
        tags,
    }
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

async function assertListOwned(dataSource: DataSource, ownerId: string, listId: string): Promise<void> {
    const rows: Array<{ id: string }> = await dataSource.query(
        'SELECT id FROM lists WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [listId, ownerId],
    )
    if (!rows[0]) {
        notFound('列表不存在')
    }
}

async function selectOwnedTask(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    options: { includeDeleted?: boolean } = {},
): Promise<TaskRow> {
    const deletedCondition = options.includeDeleted ? '' : 'AND t.deleted_at IS NULL'
    const rows: TaskRow[] = await dataSource.query(
        `SELECT t.* FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE t.id = ? AND l.owner_id = ? AND l.deleted_at IS NULL ${deletedCondition}`,
        [taskId, ownerId],
    )
    const row = rows[0]
    if (!row) {
        notFound('任务不存在')
    }
    return row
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
export async function listTasks(dataSource: DataSource, ownerId: string, listId: string): Promise<TaskDto[]> {
    await assertListOwned(dataSource, ownerId, listId)
    const modeRows: Array<{ sort_mode: string }> = await dataSource.query(
        'SELECT sort_mode FROM lists WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [listId, ownerId],
    )
    const rows: TaskRow[] = await dataSource.query(
        `SELECT t.* FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE t.list_id = ? AND l.owner_id = ? AND t.deleted_at IS NULL
         ORDER BY ${taskOrder(modeRows[0]?.sort_mode ?? 'manual')}`,
        [listId, ownerId],
    )
    const [steps, tags] = await Promise.all([
        listStepsForTasks(dataSource, rows.map((row) => row.id)),
        listTagsForTasks(dataSource, rows.map((row) => row.id)),
    ])
    return rows.map((row) => mapTask(row, steps.get(row.id) ?? [], tags.get(row.id) ?? []))
}

export async function getTask(dataSource: DataSource, ownerId: string, taskId: string): Promise<TaskDto> {
    const row = await selectOwnedTask(dataSource, ownerId, taskId)
    const [steps, tags] = await Promise.all([
        listStepsForTasks(dataSource, [row.id]),
        listTagsForTasks(dataSource, [row.id]),
    ])
    return mapTask(row, steps.get(row.id) ?? [], tags.get(row.id) ?? [])
}

export async function createTask(
    dataSource: DataSource,
    ownerId: string,
    listId: string,
    input: CreateTaskInput,
): Promise<TaskDto> {
    await assertListOwned(dataSource, ownerId, listId)
    const id = uuidv7()
    const now = nowIso()
    const orderRows: Array<{ max_order: number | null }> = await dataSource.query(
        'SELECT MAX(sort_order) AS max_order FROM tasks WHERE list_id = ?',
        [listId],
    )
    const sortOrder = Number(orderRows[0]?.max_order ?? 0) + SORT_STEP
    await dataSource.query(
        `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz,
                            scheduled_start, scheduled_end, tz, rrule, rrule_dtstart, next_occurrence_at,
                            my_day_on, assignee_type, assignee_id, sort_order, version,
                            created_at, updated_at, completed_at, deleted_at)
         VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, NULL, NULL, ?, 0, ?, ?, NULL, NULL)`,
        [
            id,
            listId,
            input.title,
            input.notes ?? null,
            input.importance ?? 0,
            toTimestamp(input.dueAt),
            input.dueTz ?? null,
            toTimestamp(input.scheduledStart),
            toTimestamp(input.scheduledEnd),
            input.myDayOn ?? null,
            sortOrder,
            now,
            now,
        ],
    )
    return getTask(dataSource, ownerId, id)
}

export async function updateTask(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    input: UpdateTaskInput,
): Promise<TaskDto> {
    const existing = await selectOwnedTask(dataSource, ownerId, taskId)
    if (input.listId && input.listId !== existing.list_id) {
        await assertListOwned(dataSource, ownerId, input.listId)
    }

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
        assign('status', input.status)
        if (input.status === 'done' && existing.status !== 'done') {
            assign('completed_at', existing.completed_at ?? nowIso())
        } else if (input.status !== 'done') {
            assign('completed_at', null)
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
    }
    assign('updated_at', nowIso())
    fields.push('version = version + 1')
    values.push(taskId)
    await dataSource.query(
        `UPDATE tasks SET ${fields.join(', ')} WHERE id = ? AND deleted_at IS NULL`,
        values,
    )
    return getTask(dataSource, ownerId, taskId)
}

export async function deleteTask(dataSource: DataSource, ownerId: string, taskId: string): Promise<void> {
    await selectOwnedTask(dataSource, ownerId, taskId)
    const now = nowIso()
    await dataSource.query(
        `UPDATE tasks SET deleted_at = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND deleted_at IS NULL`,
        [now, now, taskId],
    )
}

export async function restoreTask(dataSource: DataSource, ownerId: string, taskId: string): Promise<TaskDto> {
    const row = await selectOwnedTask(dataSource, ownerId, taskId, { includeDeleted: true })
    if (row.deleted_at === null) {
        badRequest('任务未删除')
    }
    await assertListOwned(dataSource, ownerId, row.list_id)
    const now = nowIso()
    await dataSource.query(
        `UPDATE tasks SET deleted_at = NULL, updated_at = ?, version = version + 1 WHERE id = ?`,
        [now, taskId],
    )
    return getTask(dataSource, ownerId, taskId)
}

async function selectOwnedStep(
    dataSource: DataSource,
    ownerId: string,
    stepId: string,
): Promise<StepRow & { deleted_at: string | null }> {
    const rows: Array<StepRow & { deleted_at: string | null }> = await dataSource.query(
        `SELECT s.id, s.task_id, s.title, s.done, s.sort_order, s.deleted_at
         FROM task_steps s
         JOIN tasks t ON t.id = s.task_id
         JOIN lists l ON l.id = t.list_id
         WHERE s.id = ? AND l.owner_id = ? AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [stepId, ownerId],
    )
    const row = rows[0]
    if (!row || row.deleted_at !== null) {
        notFound('步骤不存在')
    }
    return row
}

/**
 * 手动排序：按传入顺序重写 sort_order；仅 manual 模式允许。
 */
export async function reorderTasks(
    dataSource: DataSource,
    ownerId: string,
    listId: string,
    taskIds: string[],
): Promise<void> {
    const listRows: Array<{ sort_mode: string }> = await dataSource.query(
        'SELECT sort_mode FROM lists WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [listId, ownerId],
    )
    if (!listRows[0]) {
        notFound('列表不存在')
    }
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
}

export async function createStep(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    input: CreateStepInput,
): Promise<TaskStepDto> {
    await selectOwnedTask(dataSource, ownerId, taskId)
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
    return { id, title: input.title, done: false, sortOrder }
}

export async function updateStep(
    dataSource: DataSource,
    ownerId: string,
    stepId: string,
    input: UpdateStepInput,
): Promise<TaskStepDto> {
    const existing = await selectOwnedStep(dataSource, ownerId, stepId)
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
    return {
        id: stepId,
        title: input.title ?? existing.title,
        done: input.done ?? Boolean(existing.done),
        sortOrder: input.sortOrder ?? Number(existing.sort_order),
    }
}

export async function deleteStep(dataSource: DataSource, ownerId: string, stepId: string): Promise<void> {
    await selectOwnedStep(dataSource, ownerId, stepId)
    const now = nowIso()
    await dataSource.query(
        'UPDATE task_steps SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        [now, now, stepId],
    )
}
