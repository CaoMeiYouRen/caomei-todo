import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { ExportPackage } from '../../../shared/validation/export'
import { listLists } from '../lists'
import { listTags } from '../tags'
import { listTasks, withoutTaskRole } from '../tasks'

/**
 * JSON 整包导出。默认只导出本人拥有的列表，保证“导出 → 导入”可闭环；
 * ICS 等只读副本可传 includeShared 以覆盖共享列表。
 */
export async function buildJsonExport(
    dataSource: DataSource,
    ownerId: string,
    options: { includeShared?: boolean } = {},
): Promise<ExportPackage> {
    const { lists, groups } = await listLists(dataSource, ownerId, { ownedOnly: options.includeShared !== true })
    const tasks = []
    for (const list of lists) {
        tasks.push(...(await listTasks(dataSource, ownerId, list.id)).map(withoutTaskRole))
    }
    return {
        version: 1,
        app: 'caomei-todo',
        exportedAt: new Date().toISOString(),
        lists,
        groups,
        tasks,
        tags: await listTags(dataSource, ownerId),
    }
}

export async function importJsonPackage(
    dataSource: DataSource,
    ownerId: string,
    pkg: ExportPackage,
    replace = false,
): Promise<{ lists: number, tasks: number, tags: number }> {
    const listIds = new Set(pkg.lists.map((list) => list.id))
    const groupIds = new Set(pkg.groups.map((group) => group.id))
    const tagIds = new Set(pkg.tags.map((tag) => tag.id))
    const taskIds = new Set(pkg.tasks.map((task) => task.id))

    for (const list of pkg.lists) {
        if (list.groupId && !groupIds.has(list.groupId)) {
            throw createError({ statusCode: 400, statusMessage: `列表 ${list.name} 引用了不存在的分组` })
        }
    }
    for (const task of pkg.tasks) {
        if (!listIds.has(task.listId)) {
            throw createError({ statusCode: 400, statusMessage: `任务 ${task.title} 引用了不存在的列表` })
        }
        for (const tag of task.tags) {
            if (!tagIds.has(tag.id)) {
                throw createError({ statusCode: 400, statusMessage: `任务 ${task.title} 引用了不存在的标签` })
            }
        }
    }
    if (taskIds.size !== pkg.tasks.length) {
        throw createError({ statusCode: 400, statusMessage: '任务 ID 重复' })
    }
    if (listIds.size !== pkg.lists.length) {
        throw createError({ statusCode: 400, statusMessage: '列表 ID 重复' })
    }

    const incomingListIds = pkg.lists.map((list) => list.id)
    if (incomingListIds.length > 0) {
        const placeholders = incomingListIds.map(() => '?').join(', ')
        const existing: Array<{ id: string, owner_id: string }> = await dataSource.query(
            `SELECT id, owner_id FROM lists WHERE id IN (${placeholders})`,
            incomingListIds,
        )
        if (existing.some((row) => row.owner_id !== ownerId)) {
            throw createError({
                statusCode: 409,
                statusMessage: '导入包包含他人的共享列表，请重新导出仅含本人列表的备份',
                data: { code: 'IMPORT_SHARED_LIST' },
            })
        }
    }

    return dataSource.transaction(async (manager) => {
        if (replace) {
            await manager.query(
                'DELETE FROM lists WHERE owner_id = ?',
                [ownerId],
            )
            await manager.query('DELETE FROM list_groups WHERE owner_id = ?', [ownerId])
            await manager.query('DELETE FROM tags WHERE owner_id = ?', [ownerId])
        }

        for (const [table, ids] of [
            ['lists', [...listIds]],
            ['tasks', [...taskIds]],
            ['tags', [...tagIds]],
            ['list_groups', [...groupIds]],
        ] as const) {
            if (!ids.length) {
                continue
            }
            const placeholders = ids.map(() => '?').join(', ')
            const existing: Array<{ id: string }> = await manager.query(
                `SELECT id FROM ${table} WHERE id IN (${placeholders})`,
                ids,
            )
            if (existing.length) {
                throw createError({ statusCode: 409, statusMessage: '导入包与现有数据 ID 冲突，请先清空或更换导入包' })
            }
        }

        for (const group of pkg.groups) {
            await manager.query(
                `INSERT INTO list_groups (id, owner_id, name, sort_order, created_at, updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, NULL)`,
                [group.id, ownerId, group.name, group.sortOrder, new Date().toISOString(), new Date().toISOString()],
            )
        }
        for (const tag of pkg.tags) {
            await manager.query(
                'INSERT INTO tags (id, owner_id, name, color, deleted_at) VALUES (?, ?, ?, ?, NULL)',
                [tag.id, ownerId, tag.name, tag.color],
            )
        }
        for (const list of pkg.lists) {
            await manager.query(
                `INSERT INTO lists (id, owner_id, group_id, name, color, icon, sort_order, sort_mode, version, created_at, updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
                [
                    list.id,
                    ownerId,
                    list.groupId,
                    list.name,
                    list.color,
                    list.icon,
                    list.sortOrder,
                    list.sortMode,
                    list.version,
                    new Date().toISOString(),
                    new Date().toISOString(),
                ],
            )
        }
        for (const task of pkg.tasks) {
            await manager.query(
                `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz,
                                    scheduled_start, scheduled_end, tz, rrule, rrule_dtstart, next_occurrence_at,
                                    my_day_on, assignee_type, assignee_id, sort_order, version,
                                    created_at, updated_at, completed_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
                [
                    task.id,
                    task.listId,
                    task.title,
                    task.notes,
                    task.status,
                    task.importance,
                    task.dueAt,
                    task.dueTz,
                    task.scheduledStart,
                    task.scheduledEnd,
                    task.tz,
                    task.rrule,
                    task.rruleDtstart,
                    task.nextOccurrenceAt,
                    task.myDayOn,
                    task.assigneeType ?? null,
                    task.assigneeId ?? null,
                    task.sortOrder,
                    task.version,
                    task.createdAt,
                    task.updatedAt,
                    task.completedAt,
                ],
            )
            for (const step of task.steps) {
                await manager.query(
                    `INSERT INTO task_steps (id, task_id, title, done, sort_order, created_at, updated_at, deleted_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
                    [step.id, task.id, step.title, step.done ? 1 : 0, step.sortOrder, task.createdAt, task.updatedAt],
                )
            }
            for (const tag of task.tags) {
                await manager.query(
                    'INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)',
                    [task.id, tag.id],
                )
            }
        }

        return {
            lists: pkg.lists.length,
            tasks: pkg.tasks.length,
            tags: pkg.tags.length,
        }
    })
}
