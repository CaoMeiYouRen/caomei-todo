import { createError } from 'h3'
import type { DataSource, EntityManager } from 'typeorm'
import { uuidv7 } from '../../utils/id'
import type {
    IcsImportPreview,
    IcsImportPreviewItem,
    IcsImportResult,
    IcsImportStrategy,
} from '../../../shared/types/ics-import'
import { parseIcs, type ParsedIcsTask } from '../../../shared/ics/parse'
import { getList } from '../lists'

interface ExistingTaskRow {
    id: string
    title: string
    source_uid: string | null
}

function derivedTaskId(uid: string): string | null {
    const suffix = '@caomei-todo'
    return uid.endsWith(suffix) ? uid.slice(0, -suffix.length) : null
}

function taskIdsToFind(tasks: ParsedIcsTask[]): string[] {
    return [...new Set(tasks.map((task) => derivedTaskId(task.uid)).filter((id): id is string => Boolean(id)))]
}

async function loadExisting(
    dataSource: DataSource | EntityManager,
    ownerId: string,
    tasks: ParsedIcsTask[],
): Promise<Map<string, ExistingTaskRow>> {
    const ids = taskIdsToFind(tasks)
    const uids = [...new Set(tasks.map((task) => task.uid))]
    if (!ids.length && !uids.length) {
        return new Map()
    }
    const conditions: string[] = []
    const params: unknown[] = [ownerId]
    if (ids.length) {
        conditions.push(`t.id IN (${ids.map(() => '?').join(', ')})`)
        params.push(...ids)
    }
    if (uids.length) {
        conditions.push(`t.source_uid IN (${uids.map(() => '?').join(', ')})`)
        params.push(...uids)
    }
    const rows: ExistingTaskRow[] = await dataSource.query(
        `SELECT t.id, t.title, t.source_uid
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE l.owner_id = ? AND t.deleted_at IS NULL AND l.deleted_at IS NULL
           AND (${conditions.join(' OR ')})`,
        params,
    )
    const map = new Map<string, ExistingTaskRow>()
    for (const row of rows) {
        map.set(`id:${row.id}`, row)
        if (row.source_uid) {
            map.set(`uid:${row.source_uid}`, row)
        }
    }
    return map
}

function findExisting(map: Map<string, ExistingTaskRow>, task: ParsedIcsTask): ExistingTaskRow | null {
    const id = derivedTaskId(task.uid)
    if (id && map.has(`id:${id}`)) {
        return map.get(`id:${id}`) ?? null
    }
    return map.get(`uid:${task.uid}`) ?? null
}

/**
 * 预览导入：只解析与比对，不写库。
 */
export async function previewIcsImport(
    dataSource: DataSource,
    ownerId: string,
    text: string,
    timeZone: string,
): Promise<IcsImportPreview> {
    const parsed = parseIcs(text, timeZone)
    const existing = await loadExisting(dataSource, ownerId, parsed.tasks)
    const seen = new Set<string>()
    const tasks: IcsImportPreviewItem[] = parsed.tasks.map((task) => {
        const conflict = findExisting(existing, task)
        const duplicateInFile = seen.has(task.uid)
        seen.add(task.uid)
        return {
            uid: task.uid,
            title: task.summary,
            status: task.status,
            dueAt: task.dueAt,
            allDay: task.allDay,
            tagNames: task.tagNames,
            hasAlarm: task.hasAlarm,
            conflictTaskId: conflict?.id ?? null,
            conflictTitle: conflict?.title ?? null,
            duplicateInFile,
        }
    })
    const conflicts = tasks.filter((task) => task.conflictTaskId).length
    return {
        tasks,
        issues: parsed.issues,
        conflicts,
        newCount: tasks.length - conflicts,
    }
}

async function ensureTag(manager: EntityManager, ownerId: string, name: string): Promise<{ id: string, created: boolean }> {
    const rows: Array<{ id: string, deleted_at: string | null }> = await manager.query(
        'SELECT id, deleted_at FROM tags WHERE owner_id = ? AND name = ?',
        [ownerId, name],
    )
    const existing = rows[0]
    if (existing) {
        if (existing.deleted_at !== null) {
            await manager.query('UPDATE tags SET deleted_at = NULL, updated_at = ? WHERE id = ?', [new Date().toISOString(), existing.id])
        }
        return { id: existing.id, created: false }
    }
    const id = uuidv7()
    await manager.query(
        'INSERT INTO tags (id, owner_id, name, color, deleted_at) VALUES (?, ?, ?, NULL, NULL)',
        [id, ownerId, name],
    )
    return { id, created: true }
}

function statusOf(task: ParsedIcsTask): string {
    return task.status
}

/**
 * 应用导入；整批在一个事务里执行，失败整体回滚。
 */
export async function importIcs(
    dataSource: DataSource,
    ownerId: string,
    input: { text: string, timeZone: string, listId: string, strategy: IcsImportStrategy },
): Promise<IcsImportResult> {
    await getList(dataSource, ownerId, input.listId)
    const parsed = parseIcs(input.text, input.timeZone)
    if (!parsed.tasks.length) {
        throw createError({ statusCode: 400, statusMessage: '没有找到可导入的 VTODO' })
    }

    return dataSource.transaction(async (manager) => {
        const existing = await loadExisting(manager, ownerId, parsed.tasks)
        const now = new Date().toISOString()
        const orderRows: Array<{ max_order: number | null }> = await manager.query(
            'SELECT MAX(sort_order) AS max_order FROM tasks WHERE list_id = ?',
            [input.listId],
        )
        let sortOrder = Number(orderRows[0]?.max_order ?? 0)
        const seen = new Set<string>()
        let created = 0
        let updated = 0
        let skipped = 0
        let tagsCreated = 0

        for (const task of parsed.tasks) {
            const conflict = findExisting(existing, task)
            const duplicateInFile = seen.has(task.uid)
            seen.add(task.uid)

            // 同一文件内重复 UID 不产生第二条任务。
            if (duplicateInFile) {
                skipped += 1
                continue
            }

            if (conflict && input.strategy === 'skip') {
                skipped += 1
                continue
            }

            let taskId: string
            let sourceUid: string | null = duplicateInFile ? null : task.uid
            if (conflict && input.strategy === 'update') {
                taskId = conflict.id
                await manager.query(
                    `UPDATE tasks SET title = ?, notes = ?, status = ?, importance = ?, due_at = ?, due_tz = ?,
                        rrule = ?, rrule_dtstart = ?, next_occurrence_at = ?, completed_at = ?, updated_at = ?, version = version + 1
                     WHERE id = ?`,
                    [
                        task.summary,
                        task.description,
                        statusOf(task),
                        task.importance,
                        task.dueAt,
                        task.dueTz,
                        task.rrule,
                        task.dtstart,
                        task.rrule ? task.dtstart ?? task.dueAt : null,
                        task.completedAt,
                        now,
                        taskId,
                    ],
                )
                updated += 1
            } else {
                if (conflict) {
                    sourceUid = null
                }
                const derived = derivedTaskId(task.uid)
                const derivedTaken = derived
                    ? (await manager.query('SELECT id FROM tasks WHERE id = ?', [derived])).length > 0
                    : false
                taskId = derived && !derivedTaken ? derived : uuidv7()
                sortOrder += 1024
                await manager.query(
                    `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz,
                                        scheduled_start, scheduled_end, tz, rrule, rrule_dtstart, next_occurrence_at,
                                        my_day_on, assignee_type, assignee_id, sort_order, version,
                                        created_at, updated_at, completed_at, source_uid, deleted_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, NULL, NULL, NULL, ?, 0, ?, ?, ?, ?, NULL)`,
                    [
                        taskId,
                        input.listId,
                        task.summary,
                        task.description,
                        statusOf(task),
                        task.importance,
                        task.dueAt,
                        task.dueTz,
                        task.rrule ? task.dueTz ?? input.timeZone : null,
                        task.rrule,
                        task.dtstart,
                        task.rrule ? task.dtstart ?? task.dueAt : null,
                        sortOrder,
                        task.createdAt ?? now,
                        task.updatedAt ?? now,
                        task.completedAt,
                        sourceUid,
                    ],
                )
                created += 1
            }

            await manager.query('DELETE FROM task_tags WHERE task_id = ?', [taskId])
            for (const name of [...new Set(task.tagNames)]) {
                const tag = await ensureTag(manager, ownerId, name)
                if (tag.created) {
                    tagsCreated += 1
                }
                await manager.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [taskId, tag.id])
            }
        }

        return { created, updated, skipped, tagsCreated, failed: [] }
    })
}
