import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { BatchTasksInput } from '../../../shared/validation/batch'
import { logChange } from '../sync/change-log'
import { materializeRemindersForTasks } from '../reminders/materialize'
import { editorListParams, editorListSql } from '../lists/access'
import { recordShareTaskEvent } from '../share-notifications'
import { recordTaskActivity } from '../lists/activity'

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

export async function batchTasks(
    dataSource: DataSource,
    ownerId: string,
    input: BatchTasksInput,
): Promise<{ updated: number }> {
    const placeholders = input.taskIds.map(() => '?').join(', ')
    const owned: Array<{ id: string }> = await dataSource.query(
        `SELECT t.id FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE t.id IN (${placeholders}) AND ${editorListSql('l')} AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [...input.taskIds, ...editorListParams(ownerId)],
    )
    if (owned.length !== input.taskIds.length) {
        badRequest('包含不存在或无权操作的任务')
    }

    if (input.action === 'move' && input.listId) {
        const target: Array<{ id: string }> = await dataSource.query(
            `SELECT l.id FROM lists l WHERE l.id = ? AND l.deleted_at IS NULL AND ${editorListSql('l')}`,
            [input.listId, ...editorListParams(ownerId)],
        )
        if (!target[0]) {
            badRequest('目标列表不存在')
        }
    }

    if (input.action === 'addTags' || input.action === 'removeTags') {
        const tagIds = input.tagIds ?? []
        const tagPlaceholders = tagIds.map(() => '?').join(', ')
        const tags: Array<{ id: string }> = await dataSource.query(
            `SELECT id FROM tags WHERE owner_id = ? AND deleted_at IS NULL AND id IN (${tagPlaceholders})`,
            [ownerId, ...tagIds],
        )
        if (tags.length !== new Set(tagIds).size) {
            badRequest('包含不存在或无权使用的标签')
        }
    }

    const now = nowIso()
    await dataSource.transaction(async (manager) => {
        switch (input.action) {
            case 'complete':
                await manager.query(
                    `UPDATE tasks SET status = 'done', completed_at = COALESCE(completed_at, ?),
                        updated_at = ?, version = version + 1
                     WHERE id IN (${placeholders})`,
                    [now, now, ...input.taskIds],
                )
                break
            case 'uncomplete':
                await manager.query(
                    `UPDATE tasks SET status = 'todo', completed_at = NULL, updated_at = ?, version = version + 1
                     WHERE id IN (${placeholders})`,
                    [now, ...input.taskIds],
                )
                break
            case 'delete':
                await manager.query(
                    `UPDATE tasks SET deleted_at = ?, updated_at = ?, version = version + 1
                     WHERE id IN (${placeholders})`,
                    [now, now, ...input.taskIds],
                )
                break
            case 'move':
                await manager.query(
                    `UPDATE tasks SET list_id = ?,
                        assignee_type = CASE WHEN assignee_type = 'user' THEN NULL ELSE assignee_type END,
                        assignee_id = CASE WHEN assignee_type = 'user' THEN NULL ELSE assignee_id END,
                        updated_at = ?, version = version + 1
                     WHERE id IN (${placeholders})`,
                    [input.listId, now, ...input.taskIds],
                )
                break
            case 'addTags':
                for (const taskId of input.taskIds) {
                    for (const tagId of input.tagIds ?? []) {
                        await manager.query(
                            `INSERT INTO task_tags (task_id, tag_id)
                             SELECT ?, ? WHERE NOT EXISTS (
                                 SELECT 1 FROM task_tags WHERE task_id = ? AND tag_id = ?
                             )`,
                            [taskId, tagId, taskId, tagId],
                        )
                    }
                }
                break
            case 'removeTags': {
                const tagPlaceholders = (input.tagIds ?? []).map(() => '?').join(', ')
                await manager.query(
                    `DELETE FROM task_tags
                     WHERE task_id IN (${placeholders}) AND tag_id IN (${tagPlaceholders})`,
                    [...input.taskIds, ...(input.tagIds ?? [])],
                )
                break
            }
            default:
                badRequest('未知的批量操作')
        }
    })

    for (const taskId of input.taskIds) {
        await logChange(dataSource, {
            entity: 'task',
            entityId: taskId,
            op: input.action === 'delete' ? 'delete' : 'update',
            actorId: ownerId,
        })
    }
    if (input.action === 'complete' || input.action === 'delete') {
        const listRows: Array<{ id: string, list_id: string }> = await dataSource.query(
            `SELECT id, list_id FROM tasks WHERE id IN (${placeholders})`,
            input.taskIds,
        )
        for (const row of listRows) {
            await recordShareTaskEvent(dataSource, {
                listId: row.list_id,
                taskId: row.id,
                actorId: ownerId,
                action: input.action,
            })
            await recordTaskActivity(dataSource, {
                actorId: ownerId,
                listId: row.list_id,
                taskId: row.id,
                action: input.action === 'complete' ? 'task_complete' : 'task_delete',
            })
        }
    }
    await materializeRemindersForTasks(dataSource, input.taskIds)

    return { updated: input.taskIds.length }
}
