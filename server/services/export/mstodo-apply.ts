import type {
    ExistingApplyState,
    ExistingListState,
    ExistingReminderState,
    ExistingStepState,
    ExistingTagState,
    ExistingTaskState,
} from '../../../shared/migration/microsoft-todo-apply'
import type { MicrosoftTodoImportMap } from '../../../shared/migration/microsoft-todo'
import type { ExportPackage } from '../../../shared/validation/export'

const REQUIRED_TABLES = ['user', 'lists', 'tasks', 'task_steps', 'tags', 'task_tags', 'list_groups', 'reminders', 'reminder_fires']

export type ApplySqlParam = string | number | null

export interface ApplyDatabaseReader {
    query(sql: string, params?: ApplySqlParam[]): Promise<unknown>
}
const QUERY_CHUNK_SIZE = 300

interface ListRow {
    id: string
    ownerId: string
    name: string
    color: string | null
    icon: string | null
    groupId: string | null
    sortOrder: number
    sortMode: string | null
    deletedAt: string | null
}

interface TagRow {
    id: string
    ownerId: string
    name: string
    color: string | null
    deletedAt: string | null
}

interface TaskRow {
    id: string
    listId: string
    title: string
    notes: string | null
    status: string
    importance: number
    dueAt: string | null
    dueTz: string | null
    scheduledStart: string | null
    scheduledEnd: string | null
    myDayOn: string | null
    rrule: string | null
    rruleDtstart: string | null
    tz: string | null
    nextOccurrenceAt: string | null
    sortOrder: number
    completedAt: string | null
    assigneeType: string | null
    assigneeId: string | null
    deletedAt: string | null
    tagIds: string[]
}

interface StepRow {
    id: string
    taskId: string
    title: string
    done: number
    sortOrder: number
    deletedAt: string | null
}

interface ReminderRow {
    id: string
    taskId: string
    anchor: string
    offsetSeconds: number | null
    absoluteAt: string | null
    channels: string
    escalateAfterSeconds: number
    enabled: number
}

export interface ObsoleteApplyTaskRow {
    id: string
    ownerId: string
    deletedAt: string | null
    sourceUid: string | null
    sourceKey: string
}

function chunks<T>(items: T[], size = QUERY_CHUNK_SIZE): T[][] {
    const result: T[][] = []
    for (let index = 0; index < items.length; index += size) {
        result.push(items.slice(index, index + size))
    }
    return result
}

async function queryByIds<T>(
    reader: ApplyDatabaseReader,
    sqlPrefix: string,
    ids: string[],
): Promise<T[]> {
    if (ids.length === 0) {
        return []
    }
    const rows: T[] = []
    for (const group of chunks(ids)) {
        const placeholders = group.map(() => '?').join(', ')
        rows.push(...await reader.query(`${sqlPrefix} (${placeholders})`, group) as T[])
    }
    return rows
}

/**
 * 外键 / 孤儿引用预检：损坏数据库或跨表残留一律 fail-closed，避免被内连接漏读后误判 create。
 */
export async function assertApplyForeignKeys(reader: ApplyDatabaseReader): Promise<void> {
    const rows = await reader.query('PRAGMA foreign_key_check') as unknown[]
    if (rows.length > 0) {
        throw new Error('数据库存在外键或孤儿引用，拒绝导入')
    }
}

/**
 * 数据库完整性预检：SQLite integrity_check、必要表与外键检查；只读，不修改数据库。
 */
export async function preflightDatabaseIntegrity(reader: ApplyDatabaseReader): Promise<void> {
    const integrityRows = await reader.query('PRAGMA integrity_check') as Array<Record<string, unknown>>
    if (integrityRows.length !== 1) {
        throw new Error('SQLite integrity_check 返回异常结果')
    }
    const integrity = String(Object.values(integrityRows[0] ?? {})[0] ?? '').toLowerCase()
    if (integrity !== 'ok') {
        throw new Error(`SQLite 完整性检查失败：${integrity || 'unknown'}`)
    }
    const tableRows = await reader.query(`SELECT name FROM sqlite_master WHERE type = 'table'`) as Array<{ name: string }>
    const tables = new Set(tableRows.map((row) => row.name))
    const missing = REQUIRED_TABLES.filter((table) => !tables.has(table))
    if (missing.length > 0) {
        throw new Error(`数据库缺少必要表：${missing.join(', ')}`)
    }
    await assertApplyForeignKeys(reader)
}

/**
 * 解析 --owner（用户 ID 或邮箱）为本地用户 ID；错误信息不回显输入内容。
 */
export async function resolveApplyOwnerId(reader: ApplyDatabaseReader, owner: string): Promise<string> {
    const trimmed = owner.trim()
    if (!trimmed) {
        throw new Error('需要 --owner <用户 ID 或邮箱>')
    }
    let rows: Array<{ id: string }>
    try {
        rows = await reader.query(
            'SELECT id FROM "user" WHERE id = ? OR lower(email) = lower(?) LIMIT 1',
            [trimmed, trimmed],
        ) as Array<{ id: string }>
    } catch {
        throw new Error('无法查询 user 表以确认导入用户')
    }
    const id = rows[0]?.id
    if (!id) {
        throw new Error('未找到 --owner 对应的用户')
    }
    return id
}

/**
 * 读取导入包涉及 ID 的现有数据快照；任何跨用户 / 回收站记录都 fail-closed 拒绝。
 * 只返回结构化字段供差异比较，不读取 / 输出任务备注以外的内容。
 */
export async function loadExistingApplyState(
    reader: ApplyDatabaseReader,
    ownerId: string,
    packageValue: ExportPackage,
): Promise<ExistingApplyState> {
    const state: ExistingApplyState = {
        lists: {},
        tasks: {},
        steps: {},
        tags: {},
        reminders: [],
    }

    const listIds = packageValue.lists.map((list) => list.id)
    const listRows = await queryByIds<ListRow>(
        reader,
        `SELECT id, owner_id AS ownerId, name, color, icon, group_id AS groupId, sort_order AS sortOrder,
                sort_mode AS sortMode, deleted_at AS deletedAt
         FROM lists WHERE id IN`,
        listIds,
    )
    for (const row of listRows) {
        if (row.ownerId !== ownerId) {
            throw new Error(`列表 ${row.id} 不属于当前导入用户，拒绝导入`)
        }
        if (row.deletedAt) {
            throw new Error(`列表 ${row.id} 处于回收站，拒绝导入`)
        }
        const list: ExistingListState = {
            name: row.name,
            color: row.color ?? null,
            icon: row.icon ?? null,
            groupId: row.groupId ?? null,
            sortOrder: Number(row.sortOrder),
            sortMode: row.sortMode ?? 'manual',
        }
        state.lists[row.id] = list
    }

    const tagIds = packageValue.tags.map((tag) => tag.id)
    const tagRows = await queryByIds<TagRow>(
        reader,
        `SELECT id, owner_id AS ownerId, name, color, deleted_at AS deletedAt
         FROM tags WHERE id IN`,
        tagIds,
    )
    for (const row of tagRows) {
        if (row.ownerId !== ownerId) {
            throw new Error(`标签 ${row.id} 不属于当前导入用户，拒绝导入`)
        }
        if (row.deletedAt) {
            throw new Error(`标签 ${row.id} 已在回收站，拒绝导入`)
        }
        const tag: ExistingTagState = {
            name: row.name,
            color: row.color ?? null,
        }
        state.tags[row.id] = tag
    }

    const taskIds = packageValue.tasks.map((task) => task.id)
    const taskRows = await queryByIds<Omit<TaskRow, 'tagIds'> & { listOwnerId: string, listDeletedAt: string | null }>(
        reader,
        `SELECT t.id, t.list_id AS listId, t.title, t.notes, t.status, t.importance,
                t.due_at AS dueAt, t.due_tz AS dueTz, t.scheduled_start AS scheduledStart,
                t.scheduled_end AS scheduledEnd, t.my_day_on AS myDayOn, t.rrule,
                t.rrule_dtstart AS rruleDtstart, t.tz, t.next_occurrence_at AS nextOccurrenceAt,
                t.sort_order AS sortOrder, t.completed_at AS completedAt,
                t.assignee_type AS assigneeType, t.assignee_id AS assigneeId, t.deleted_at AS deletedAt,
                l.owner_id AS listOwnerId, l.deleted_at AS listDeletedAt
         FROM tasks t JOIN lists l ON l.id = t.list_id WHERE t.id IN`,
        taskIds,
    )
    const taskTagRows = await queryByIds<{ taskId: string, tagId: string }>(
        reader,
        'SELECT task_id AS taskId, tag_id AS tagId FROM task_tags WHERE task_id IN',
        taskIds,
    )
    const tagsByTask = new Map<string, string[]>()
    for (const row of taskTagRows) {
        const list = tagsByTask.get(row.taskId) ?? []
        list.push(row.tagId)
        tagsByTask.set(row.taskId, list)
    }
    for (const row of taskRows) {
        if (row.listOwnerId !== ownerId) {
            throw new Error(`任务 ${row.id} 不属于当前导入用户，拒绝导入`)
        }
        if (row.listDeletedAt) {
            throw new Error(`任务 ${row.id} 所属列表在回收站，拒绝导入`)
        }
        if (row.deletedAt) {
            throw new Error(`任务 ${row.id} 处于回收站，拒绝导入`)
        }
        const task: ExistingTaskState = {
            listId: row.listId,
            title: row.title,
            notes: row.notes ?? null,
            status: row.status,
            importance: Number(row.importance),
            dueAt: row.dueAt ?? null,
            dueTz: row.dueTz ?? null,
            scheduledStart: row.scheduledStart ?? null,
            scheduledEnd: row.scheduledEnd ?? null,
            myDayOn: row.myDayOn ?? null,
            rrule: row.rrule ?? null,
            rruleDtstart: row.rruleDtstart ?? null,
            tz: row.tz ?? null,
            nextOccurrenceAt: row.nextOccurrenceAt ?? null,
            sortOrder: Number(row.sortOrder),
            completedAt: row.completedAt ?? null,
            assigneeType: row.assigneeType ?? null,
            assigneeId: row.assigneeId ?? null,
            tagIds: tagsByTask.get(row.id) ?? [],
        }
        state.tasks[row.id] = task
    }

    const stepIds = packageValue.tasks.flatMap((task) => task.steps.map((step) => step.id))
    const stepRows = await queryByIds<StepRow & { ownerId: string, listDeletedAt: string | null, taskDeletedAt: string | null }>(
        reader,
        `SELECT s.id, s.task_id AS taskId, s.title, s.done, s.sort_order AS sortOrder, s.deleted_at AS deletedAt,
                l.owner_id AS ownerId, l.deleted_at AS listDeletedAt, t.deleted_at AS taskDeletedAt
         FROM task_steps s
         JOIN tasks t ON t.id = s.task_id
         JOIN lists l ON l.id = t.list_id
         WHERE s.id IN`,
        stepIds,
    )
    for (const row of stepRows) {
        if (row.ownerId !== ownerId) {
            throw new Error(`步骤 ${row.id} 不属于当前导入用户，拒绝导入`)
        }
        if (row.deletedAt || row.listDeletedAt || row.taskDeletedAt) {
            throw new Error(`步骤 ${row.id} 处于回收站，拒绝导入`)
        }
        const step: ExistingStepState = {
            taskId: row.taskId,
            title: row.title,
            done: Number(row.done) === 1,
            sortOrder: Number(row.sortOrder),
        }
        state.steps[row.id] = step
    }

    const reminderRows = await queryByIds<ReminderRow>(
        reader,
        `SELECT id, task_id AS taskId, anchor, offset_seconds AS offsetSeconds, absolute_at AS absoluteAt,
                channels, escalate_after_seconds AS escalateAfterSeconds, enabled
         FROM reminders WHERE task_id IN`,
        taskIds,
    )
    const taskIdSet = new Set(taskIds)
    for (const row of reminderRows) {
        if (!taskIdSet.has(row.taskId)) {
            continue
        }
        const reminder: ExistingReminderState = {
            id: row.id,
            taskId: row.taskId,
            anchor: row.anchor,
            offsetSeconds: row.offsetSeconds === null ? null : Number(row.offsetSeconds),
            absoluteAt: row.absoluteAt ?? null,
            channels: row.channels,
            escalateAfterSeconds: Number(row.escalateAfterSeconds ?? 300),
            enabled: Number(row.enabled) === 1,
        }
        state.reminders.push(reminder)
    }

    return state
}

/**
 * 找出 import-map 中存在、但当前导入包已不包含的本地任务映射；只读查询归属与删除状态。
 * 供 dry-run 报告与 apply 清理（默认不删）使用。
 */
export async function loadObsoleteApplyTasks(
    reader: ApplyDatabaseReader,
    importMap: MicrosoftTodoImportMap,
    packageValue: ExportPackage,
): Promise<ObsoleteApplyTaskRow[]> {
    const currentIds = new Set(packageValue.tasks.map((task) => task.id))
    const entries = Object.entries(importMap.tasks).filter(([, id]) => !currentIds.has(id))
    if (entries.length === 0) {
        return []
    }
    const sourceKeyById = new Map(entries.map(([sourceKey, id]) => [id, sourceKey]))
    const rows = await queryByIds<Omit<ObsoleteApplyTaskRow, 'sourceKey'>>(
        reader,
        `SELECT t.id, l.owner_id AS ownerId, t.deleted_at AS deletedAt, t.source_uid AS sourceUid
         FROM tasks t JOIN lists l ON l.id = t.list_id
         WHERE t.id IN`,
        entries.map(([, id]) => id),
    )
    return rows.map((row) => ({
        ...row,
        sourceUid: row.sourceUid ?? null,
        sourceKey: sourceKeyById.get(row.id) ?? '',
    }))
}
