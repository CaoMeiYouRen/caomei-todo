import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { TagDto } from '../../../shared/types/tags'
import type { CreateTagInput, UpdateTagInput } from '../../../shared/validation/tags'
import { uuidv7 } from '../../utils/id'
import { logChange } from '../sync/change-log'

interface TagRow {
    id: string
    name: string
    color: string | null
    deleted_at: string | null
    task_count: number
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function conflict(message: string): never {
    throw createError({ statusCode: 409, statusMessage: message })
}

function mapTag(row: TagRow): TagDto {
    return {
        id: row.id,
        name: row.name,
        color: row.color,
        taskCount: Number(row.task_count ?? 0),
    }
}

export async function listTags(dataSource: DataSource, ownerId: string): Promise<TagDto[]> {
    const rows: TagRow[] = await dataSource.query(
        `SELECT g.id, g.name, g.color, g.deleted_at,
            (SELECT COUNT(DISTINCT tt.task_id)
             FROM task_tags tt
             JOIN tasks t ON t.id = tt.task_id
             JOIN lists l ON l.id = t.list_id
             WHERE tt.tag_id = g.id AND t.deleted_at IS NULL AND l.deleted_at IS NULL) AS task_count
         FROM tags g
         WHERE g.owner_id = ? AND g.deleted_at IS NULL
         ORDER BY g.name ASC`,
        [ownerId],
    )
    return rows.map(mapTag)
}

export async function createTag(dataSource: DataSource, ownerId: string, input: CreateTagInput): Promise<TagDto> {
    const existing: TagRow[] = await dataSource.query(
        `SELECT g.id, g.name, g.color, g.deleted_at,
            (SELECT COUNT(DISTINCT tt.task_id)
             FROM task_tags tt
             JOIN tasks t ON t.id = tt.task_id
             JOIN lists l ON l.id = t.list_id
             WHERE tt.tag_id = g.id AND t.deleted_at IS NULL AND l.deleted_at IS NULL) AS task_count
         FROM tags g
         WHERE g.owner_id = ? AND g.name = ?`,
        [ownerId, input.name],
    )
    const row = existing[0]
    if (row) {
        if (row.deleted_at === null) {
            return mapTag(row)
        }
        await dataSource.query(
            'UPDATE tags SET deleted_at = NULL, color = ? WHERE id = ?',
            [input.color ?? row.color, row.id],
        )
        return {
            id: row.id,
            name: row.name,
            color: input.color ?? row.color,
            taskCount: Number(row.task_count ?? 0),
        }
    }
    const id = uuidv7()
    await dataSource.query(
        'INSERT INTO tags (id, owner_id, name, color, deleted_at) VALUES (?, ?, ?, ?, NULL)',
        [id, ownerId, input.name, input.color ?? null],
    )
    const created = { id, name: input.name, color: input.color ?? null, taskCount: 0 }
    await logChange(dataSource, {
        entity: 'tag',
        entityId: id,
        op: 'create',
        actorId: ownerId,
        payload: created,
    })
    return created
}

export async function updateTag(
    dataSource: DataSource,
    ownerId: string,
    tagId: string,
    input: UpdateTagInput,
): Promise<TagDto> {
    const rows: TagRow[] = await dataSource.query(
        `SELECT g.id, g.name, g.color, g.deleted_at,
            (SELECT COUNT(DISTINCT tt.task_id)
             FROM task_tags tt
             JOIN tasks t ON t.id = tt.task_id
             JOIN lists l ON l.id = t.list_id
             WHERE tt.tag_id = g.id AND t.deleted_at IS NULL AND l.deleted_at IS NULL) AS task_count
         FROM tags g
         WHERE g.id = ? AND g.owner_id = ? AND g.deleted_at IS NULL`,
        [tagId, ownerId],
    )
    const existing = rows[0]
    if (!existing) {
        notFound('标签不存在')
    }
    if (input.name && input.name !== existing.name) {
        const duplicate: Array<{ id: string }> = await dataSource.query(
            'SELECT id FROM tags WHERE owner_id = ? AND name = ? AND deleted_at IS NULL AND id <> ?',
            [ownerId, input.name, tagId],
        )
        if (duplicate[0]) {
            conflict('已存在同名标签')
        }
    }
    const fields: string[] = []
    const values: unknown[] = []
    if (input.name !== undefined) {
        fields.push('name = ?')
        values.push(input.name)
    }
    if (input.color !== undefined) {
        fields.push('color = ?')
        values.push(input.color)
    }
    values.push(tagId)
    await dataSource.query(
        `UPDATE tags SET ${fields.join(', ')} WHERE id = ?`,
        values,
    )
    const updated = {
        id: tagId,
        name: input.name ?? existing.name,
        color: input.color !== undefined ? input.color : existing.color,
        taskCount: Number(existing.task_count ?? 0),
    }
    await logChange(dataSource, {
        entity: 'tag',
        entityId: tagId,
        op: 'update',
        actorId: ownerId,
        payload: updated,
    })
    return updated
}

/**
 * 软删除标签；任务关联保留，恢复同名标签时自动恢复历史关联。
 */
export async function deleteTag(dataSource: DataSource, ownerId: string, tagId: string): Promise<void> {
    const rows: Array<{ id: string }> = await dataSource.query(
        'SELECT id FROM tags WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
        [tagId, ownerId],
    )
    if (!rows[0]) {
        notFound('标签不存在')
    }
    await dataSource.query(
        'UPDATE tags SET deleted_at = ? WHERE id = ?',
        [new Date().toISOString(), tagId],
    )
    await logChange(dataSource, { entity: 'tag', entityId: tagId, op: 'delete', actorId: ownerId })
}

async function assertTaskOwned(dataSource: DataSource, ownerId: string, taskId: string): Promise<void> {
    const rows: Array<{ id: string }> = await dataSource.query(
        `SELECT t.id FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE t.id = ? AND l.owner_id = ? AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [taskId, ownerId],
    )
    if (!rows[0]) {
        notFound('任务不存在')
    }
}

export async function setTaskTags(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    tagIds: string[],
): Promise<TagDto[]> {
    await assertTaskOwned(dataSource, ownerId, taskId)
    if (new Set(tagIds).size !== tagIds.length) {
        throw createError({ statusCode: 400, statusMessage: '标签不能重复' })
    }
    if (tagIds.length > 0) {
        const placeholders = tagIds.map(() => '?').join(', ')
        const rows: Array<{ id: string }> = await dataSource.query(
            `SELECT id FROM tags WHERE owner_id = ? AND deleted_at IS NULL AND id IN (${placeholders})`,
            [ownerId, ...tagIds],
        )
        if (rows.length !== tagIds.length) {
            throw createError({ statusCode: 400, statusMessage: '标签不存在或不属于当前用户' })
        }
    }
    await dataSource.transaction(async (manager) => {
        await manager.query('DELETE FROM task_tags WHERE task_id = ?', [taskId])
        for (const tagId of tagIds) {
            await manager.query(
                'INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)',
                [taskId, tagId],
            )
        }
    })
    await logChange(dataSource, { entity: 'task', entityId: taskId, op: 'update', actorId: ownerId })
    const rows: Array<{ id: string, name: string, color: string | null }> = tagIds.length
        ? await dataSource.query(
            `SELECT id, name, color FROM tags
             WHERE owner_id = ? AND deleted_at IS NULL AND id IN (${tagIds.map(() => '?').join(', ')})
             ORDER BY name ASC`,
            [ownerId, ...tagIds],
        )
        : []
    return rows.map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        taskCount: 0,
    }))
}

/**
 * 批量加载任务标签，供任务 DTO 使用。
 */
export async function listTagsForTasks(dataSource: DataSource, taskIds: string[]): Promise<Map<string, TagDto[]>> {
    const map = new Map<string, TagDto[]>()
    if (taskIds.length === 0) {
        return map
    }
    const placeholders = taskIds.map(() => '?').join(', ')
    const rows: Array<{ task_id: string, id: string, name: string, color: string | null }> = await dataSource.query(
        `SELECT tt.task_id, g.id, g.name, g.color
         FROM task_tags tt
         JOIN tags g ON g.id = tt.tag_id
         WHERE tt.task_id IN (${placeholders}) AND g.deleted_at IS NULL
         ORDER BY g.name ASC`,
        taskIds,
    )
    for (const row of rows) {
        const tags = map.get(row.task_id) ?? []
        tags.push({ id: row.id, name: row.name, color: row.color, taskCount: 0 })
        map.set(row.task_id, tags)
    }
    return map
}
