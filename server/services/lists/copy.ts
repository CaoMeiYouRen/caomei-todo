import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { createError } from 'h3'
import type { DataSource, EntityManager } from 'typeorm'
import type { TodoListSummary } from '../../../shared/types/lists'
import { firstOccurrence } from '../../../shared/recurrence'
import { uuidv7 } from '../../utils/id'
import { backgroundDir, resolveBackgroundPath } from '../list-backgrounds'
import { ensureTag } from '../tags'
import { logChange } from '../sync/change-log'
import { addListOwnerMember, assertListRole } from './permissions'
import { getList } from './index'

const SORT_STEP = 1024
const COPY_TASK_LIMIT = 1000
const CUSTOM_PREFIX = 'custom:'
const BACKGROUND_STORAGE_PATTERN = /^[0-9a-f-]{36}\.(jpg|png|webp)$/

interface SourceListRow {
    id: string
    name: string
    color: string | null
    icon: string | null
    sort_mode: string
    background_key: string | null
}

interface SourceTaskRow {
    id: string
    title: string
    notes: string | null
    importance: number
    due_at: string | null
    due_tz: string | null
    scheduled_start: string | null
    scheduled_end: string | null
    tz: string | null
    rrule: string | null
    rrule_dtstart: string | null
    next_occurrence_at: string | null
    sort_order: number
}

interface SourceStepRow {
    id: string
    task_id: string
    title: string
    sort_order: number
}

interface SourceTagRow {
    task_id: string
    name: string
    color: string | null
}

interface PreparedBackground {
    key: string | null
    /** 需要在新事务失败时清理的新文件。 */
    copiedPath: string | null
}

export interface CopyListResult {
    list: TodoListSummary
    tasks: number
}

function nowIso(): string {
    return new Date().toISOString()
}

function copyLimitError(): never {
    throw createError({
        statusCode: 400,
        statusMessage: '单个列表最多复制 1000 个任务',
        data: { code: 'list_copy_limit' },
    })
}

function nextOccurrenceForCopy(row: SourceTaskRow): string | null {
    if (row.next_occurrence_at) {
        return row.next_occurrence_at
    }
    if (!row.rrule) {
        return null
    }
    const dtstart = row.rrule_dtstart ?? row.due_at
    if (!dtstart) {
        return null
    }
    return firstOccurrence(row.rrule, dtstart, row.tz ?? 'UTC')
}

/**
 * 复制自定义背景文件；原文件缺失时返回 null（副本回退纯色）。
 */
async function prepareBackground(sourceKey: string | null, directory: string): Promise<PreparedBackground> {
    if (!sourceKey) {
        return { key: null, copiedPath: null }
    }
    if (!sourceKey.startsWith(CUSTOM_PREFIX)) {
        return { key: sourceKey, copiedPath: null }
    }
    const storageKey = sourceKey.slice(CUSTOM_PREFIX.length)
    if (!BACKGROUND_STORAGE_PATTERN.test(storageKey)) {
        return { key: null, copiedPath: null }
    }
    const sourcePath = resolveBackgroundPath(directory, storageKey)
    if (!sourcePath) {
        return { key: null, copiedPath: null }
    }
    try {
        const buffer = await readFile(sourcePath)
        const ext = storageKey.split('.').pop() ?? 'png'
        const nextStorageKey = `${uuidv7()}.${ext}`
        const targetPath = resolveBackgroundPath(directory, nextStorageKey)
        if (!targetPath) {
            return { key: null, copiedPath: null }
        }
        await mkdir(dirname(targetPath), { recursive: true })
        await writeFile(targetPath, buffer)
        return { key: `${CUSTOM_PREFIX}${nextStorageKey}`, copiedPath: targetPath }
    } catch {
        // 文件缺失或不可读时副本不带背景，不阻塞复制。
        return { key: null, copiedPath: null }
    }
}

async function maxSortOrder(manager: EntityManager, ownerId: string): Promise<number> {
    const rows: Array<{ max_order: number | null }> = await manager.query(
        'SELECT MAX(sort_order) AS max_order FROM lists WHERE owner_id = ?',
        [ownerId],
    )
    return Number(rows[0]?.max_order ?? 0) + SORT_STEP
}

/**
 * 把列表复制成操作者名下的独立副本；任务内容 / 结构 / 时区 / 重复规则保留，
 * 完成状态、指派、我的一天、提醒、附件、成员与 occurrence 历史不复制。
 */
export async function copyList(
    dataSource: DataSource,
    userId: string,
    sourceListId: string,
    name: string,
    options: { dir?: string } = {},
): Promise<CopyListResult> {
    await assertListRole(dataSource, userId, sourceListId, 'editor')

    const countRows: Array<{ count: number }> = await dataSource.query(
        'SELECT COUNT(*) AS count FROM tasks WHERE list_id = ? AND deleted_at IS NULL',
        [sourceListId],
    )
    if (Number(countRows[0]?.count ?? 0) > COPY_TASK_LIMIT) {
        copyLimitError()
    }

    const listRows: SourceListRow[] = await dataSource.query(
        `SELECT id, name, color, icon, sort_mode, background_key
         FROM lists WHERE id = ? AND deleted_at IS NULL`,
        [sourceListId],
    )
    const source = listRows[0]
    if (!source) {
        throw createError({ statusCode: 404, statusMessage: '列表不存在' })
    }

    const directory = backgroundDir(options.dir)
    const prepared = await prepareBackground(source.background_key, directory)
    const newListId = uuidv7()
    const now = nowIso()

    try {
        await dataSource.transaction(async (manager) => {
            // 事务内复核上限：计数与写入在同一事务，避免「检查后被并发追加」越过 1000。
            const inTx: Array<{ count: number }> = await manager.query(
                'SELECT COUNT(*) AS count FROM tasks WHERE list_id = ? AND deleted_at IS NULL',
                [sourceListId],
            )
            if (Number(inTx[0]?.count ?? 0) > COPY_TASK_LIMIT) {
                copyLimitError()
            }
            const sortOrder = await maxSortOrder(manager, userId)
            await manager.query(
                `INSERT INTO lists (id, owner_id, group_id, name, color, icon, sort_order, sort_mode, background_key, version, created_at, updated_at, deleted_at)
                 VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, 0, ?, ?, NULL)`,
                [newListId, userId, name, source.color, source.icon, sortOrder, source.sort_mode, prepared.key, now, now],
            )
            await addListOwnerMember(manager, newListId, userId)
            await logChange(manager, {
                entity: 'list',
                entityId: newListId,
                op: 'create',
                actorId: userId,
            })

            const tasks: SourceTaskRow[] = await manager.query(
                `SELECT id, title, notes, importance, due_at, due_tz, scheduled_start, scheduled_end, tz,
                        rrule, rrule_dtstart, next_occurrence_at, sort_order
                 FROM tasks WHERE list_id = ? AND deleted_at IS NULL
                 ORDER BY sort_order ASC, created_at ASC`,
                [sourceListId],
            )
            const taskIds = tasks.map((task) => task.id)
            const steps: SourceStepRow[] = taskIds.length
                ? await manager.query(
                    `SELECT id, task_id, title, sort_order FROM task_steps
                     WHERE task_id IN (${taskIds.map(() => '?').join(', ')}) AND deleted_at IS NULL
                     ORDER BY sort_order ASC, created_at ASC`,
                    taskIds,
                )
                : []
            const tagRows: SourceTagRow[] = taskIds.length
                ? await manager.query(
                    `SELECT tt.task_id, g.name, g.color FROM task_tags tt
                     JOIN tags g ON g.id = tt.tag_id
                     WHERE tt.task_id IN (${taskIds.map(() => '?').join(', ')}) AND g.deleted_at IS NULL
                     ORDER BY g.name ASC`,
                    taskIds,
                )
                : []

            const stepsByTask = new Map<string, SourceStepRow[]>()
            for (const step of steps) {
                const list = stepsByTask.get(step.task_id) ?? []
                list.push(step)
                stepsByTask.set(step.task_id, list)
            }
            const tagIdsByName = new Map<string, string>()
            for (const tag of tagRows) {
                if (!tagIdsByName.has(tag.name)) {
                    const ensured = await ensureTag(manager, userId, tag.name, tag.color)
                    tagIdsByName.set(tag.name, ensured.id)
                }
            }

            for (const [index, task] of tasks.entries()) {
                const newTaskId = uuidv7()
                const nextOccurrenceAt = nextOccurrenceForCopy(task)
                const dueAt = task.due_at ?? (task.rrule ? nextOccurrenceAt : null)
                await manager.query(
                    `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz,
                                        scheduled_start, scheduled_end, tz, rrule, rrule_dtstart, next_occurrence_at,
                                        my_day_on, assignee_type, assignee_id, sort_order, version,
                                        created_at, updated_at, completed_at, source_uid, deleted_at)
                     VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 0, ?, ?, NULL, NULL, NULL)`,
                    [
                        newTaskId,
                        newListId,
                        task.title,
                        task.notes,
                        Number(task.importance),
                        dueAt,
                        task.due_tz,
                        task.scheduled_start,
                        task.scheduled_end,
                        task.tz,
                        task.rrule,
                        task.rrule_dtstart,
                        nextOccurrenceAt,
                        (index + 1) * SORT_STEP,
                        now,
                        now,
                    ],
                )
                for (const [stepIndex, step] of (stepsByTask.get(task.id) ?? []).entries()) {
                    await manager.query(
                        `INSERT INTO task_steps (id, task_id, title, done, sort_order, created_at, updated_at, deleted_at)
                         VALUES (?, ?, ?, 0, ?, ?, ?, NULL)`,
                        [uuidv7(), newTaskId, step.title, (stepIndex + 1) * SORT_STEP, now, now],
                    )
                }
                // 共享任务可能同时挂不同 owner 的同名标签，映射到复制者命名空间后同一任务只保留一条关联。
                const linkedTagIds = new Set<string>()
                for (const tag of tagRows.filter((row) => row.task_id === task.id)) {
                    const tagId = tagIdsByName.get(tag.name)
                    if (!tagId || linkedTagIds.has(tagId)) {
                        continue
                    }
                    linkedTagIds.add(tagId)
                    await manager.query(
                        'INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)',
                        [newTaskId, tagId],
                    )
                }
                await logChange(manager, { entity: 'task', entityId: newTaskId, op: 'create', actorId: userId, listId: newListId })
            }

        })
    } catch (error) {
        if (prepared.copiedPath) {
            await unlink(prepared.copiedPath).catch(() => undefined)
        }
        throw error
    }

    return {
        list: await getList(dataSource, userId, newListId),
        tasks: Number(countRows[0]?.count ?? 0),
    }
}
