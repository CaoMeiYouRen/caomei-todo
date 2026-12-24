import type { DataSource } from 'typeorm'
import type { ExportPackage } from '../../../shared/validation/export'
import type { MicrosoftTodoImportMap, MicrosoftTodoReminder, MigrationWarning } from '../../../shared/migration/microsoft-todo'
import {
    buildMicrosoftTodoApplyPlan,
    isSameExistingList,
    isSameExistingStep,
    isSameExistingTag,
    isSameExistingTask,
    isSameReminderTaskTime,
    type MicrosoftTodoApplyPlan,
} from '../../../shared/migration/microsoft-todo-apply'
import { uuidv7 } from '../../utils/id'
import {
    assertApplyForeignKeys,
    loadExistingApplyState,
    loadObsoleteApplyTasks,
    type ApplyDatabaseReader,
    type ApplySqlParam,
} from './mstodo-apply'

export interface ExecuteMstodoApplyInput {
    ownerId: string
    packageValue: ExportPackage
    importMap: MicrosoftTodoImportMap
    reminders: MicrosoftTodoReminder[]
    warnings: MigrationWarning[]
    prune: boolean
    pruneConfirmed: boolean
    now?: Date
}

export interface MstodoApplyExecutionResult {
    plan: MicrosoftTodoApplyPlan
    remindersCreated: number
    reminderWarnings: number
    prune: {
        requested: boolean
        confirmed: boolean
        retained: number
        deleted: number
    }
}

function nowOf(input: ExecuteMstodoApplyInput): string {
    return (input.now ?? new Date()).toISOString()
}

function sameTagIds(left: string[], right: string[]): boolean {
    if (left.length !== right.length) {
        return false
    }
    const sortedLeft = [...left].sort()
    const sortedRight = [...right].sort()
    return sortedLeft.every((value, index) => value === sortedRight[index])
}

function managerReader(manager: { query: (sql: string, params?: ApplySqlParam[]) => Promise<unknown> }): ApplyDatabaseReader {
    return {
        query: (sql, params = []) => manager.query(sql, params),
    }
}

/**
 * 在单个 SQLite 事务内幂等导入：标签 / 清单 / 任务 / 步骤 / 标签关联 / 提醒，
 * 并按显式二次确认执行源任务软删除。任何异常由事务整体回滚；不写日志内容。
 */
export async function executeMicrosoftTodoApply(
    dataSource: DataSource,
    input: ExecuteMstodoApplyInput,
): Promise<MstodoApplyExecutionResult> {
    if (input.prune && !input.pruneConfirmed) {
        throw new Error('清理源任务需要 --prune 与 --confirm-prune 二次确认')
    }
    if (input.pruneConfirmed && !input.prune) {
        throw new Error('--confirm-prune 需要与 --prune 同时使用')
    }
    const nowIso = nowOf(input)
    const { ownerId, packageValue, importMap, reminders, warnings } = input
    const sourceKeyByTaskId = new Map<string, string>()
    for (const [sourceKey, taskId] of Object.entries(importMap.tasks)) {
        if (!sourceKeyByTaskId.has(taskId)) {
            sourceKeyByTaskId.set(taskId, sourceKey)
        }
    }

    return dataSource.transaction(async (manager) => {
        const reader = managerReader(manager)
        await assertApplyForeignKeys(reader)
        const existing = await loadExistingApplyState(reader, ownerId, packageValue)
        const plan = buildMicrosoftTodoApplyPlan(packageValue, existing, reminders, warnings)

        for (const list of packageValue.lists) {
            const current = existing.lists[list.id]
            if (!current) {
                await manager.query(
                    `INSERT INTO lists (id, owner_id, group_id, name, color, icon, sort_order, sort_mode,
                                        version, created_at, updated_at, deleted_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
                    [list.id, ownerId, list.groupId, list.name, list.color, list.icon, list.sortOrder,
                        list.sortMode, list.version, nowIso, nowIso],
                )
            } else if (!isSameExistingList(current, list)) {
                await manager.query(
                    `UPDATE lists
                     SET group_id = ?, name = ?, color = ?, icon = ?, sort_order = ?, sort_mode = ?,
                         updated_at = ?, version = version + 1
                     WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
                    [list.groupId, list.name, list.color, list.icon, list.sortOrder, list.sortMode,
                        nowIso, list.id, ownerId],
                )
            }
        }

        for (const tag of packageValue.tags) {
            const current = existing.tags[tag.id]
            if (!current) {
                await manager.query(
                    'INSERT INTO tags (id, owner_id, name, color, deleted_at) VALUES (?, ?, ?, ?, NULL)',
                    [tag.id, ownerId, tag.name, tag.color],
                )
            } else if (!isSameExistingTag(current, tag)) {
                await manager.query(
                    'UPDATE tags SET name = ?, color = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL',
                    [tag.name, tag.color, tag.id, ownerId],
                )
            }
        }

        for (const task of packageValue.tasks) {
            const current = existing.tasks[task.id]
            const sourceKey = sourceKeyByTaskId.get(task.id) ?? null
            if (!current) {
                await manager.query(
                    `INSERT INTO tasks (id, list_id, title, notes, status, importance, due_at, due_tz,
                                        scheduled_start, scheduled_end, tz, rrule, rrule_dtstart, next_occurrence_at,
                                        my_day_on, assignee_type, assignee_id, sort_order, version,
                                        source_uid, created_at, updated_at, completed_at, deleted_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
                    [task.id, task.listId, task.title, task.notes, task.status, task.importance, task.dueAt,
                        task.dueTz, task.scheduledStart, task.scheduledEnd, task.tz, task.rrule, task.rruleDtstart,
                        task.nextOccurrenceAt, task.myDayOn, task.assigneeType ?? null, task.assigneeId ?? null,
                        task.sortOrder, task.version, sourceKey, task.createdAt, task.updatedAt, task.completedAt],
                )
            } else if (!isSameExistingTask(current, task)) {
                await manager.query(
                    `UPDATE tasks
                     SET list_id = ?, title = ?, notes = ?, status = ?, importance = ?, due_at = ?, due_tz = ?,
                         scheduled_start = ?, scheduled_end = ?, my_day_on = ?, rrule = ?, rrule_dtstart = ?,
                         tz = ?, next_occurrence_at = ?, sort_order = ?, assignee_type = ?, assignee_id = ?,
                         source_uid = ?, updated_at = ?, completed_at = ?, version = version + 1
                     WHERE id = ? AND deleted_at IS NULL`,
                    [task.listId, task.title, task.notes, task.status, task.importance, task.dueAt, task.dueTz,
                        task.scheduledStart, task.scheduledEnd, task.myDayOn, task.rrule, task.rruleDtstart, task.tz,
                        task.nextOccurrenceAt, task.sortOrder, task.assigneeType ?? null, task.assigneeId ?? null,
                        sourceKey, nowIso, task.completedAt, task.id],
                )
            }

            const currentTagIds = current?.tagIds ?? []
            const incomingTagIds = task.tags.map((tag) => tag.id)
            if (!sameTagIds(currentTagIds, incomingTagIds)) {
                await manager.query('DELETE FROM task_tags WHERE task_id = ?', [task.id])
                for (const tagId of incomingTagIds) {
                    await manager.query('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)', [task.id, tagId])
                }
            }

            for (const step of task.steps) {
                const currentStep = existing.steps[step.id]
                if (currentStep && currentStep.taskId !== task.id) {
                    throw new Error(`步骤 ${step.id} 的现有归属与导入包不一致`)
                }
                if (!currentStep) {
                    await manager.query(
                        `INSERT INTO task_steps (id, task_id, title, done, sort_order, created_at, updated_at, deleted_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
                        [step.id, task.id, step.title, step.done ? 1 : 0, step.sortOrder, task.createdAt, task.updatedAt],
                    )
                } else if (!isSameExistingStep(currentStep, step)) {
                    await manager.query(
                        `UPDATE task_steps SET title = ?, done = ?, sort_order = ?, updated_at = ?
                         WHERE id = ? AND deleted_at IS NULL`,
                        [step.title, step.done ? 1 : 0, step.sortOrder, nowIso, step.id],
                    )
                }
            }
        }

        let remindersCreated = 0
        for (const reminder of reminders) {
            if (existing.reminders.some((row) => isSameReminderTaskTime(row, reminder))) {
                continue
            }
            await manager.query(
                `INSERT INTO reminders (id, task_id, anchor, offset_seconds, absolute_at, channels,
                                        escalate_after_seconds, enabled, created_at, updated_at)
                 VALUES (?, ?, 'absolute', NULL, ?, ?, ?, ?, ?, ?)`,
                [uuidv7(), reminder.taskId, reminder.absoluteAt, JSON.stringify(reminder.channels),
                    reminder.escalateAfterSeconds, reminder.enabled ? 1 : 0, nowIso, nowIso],
            )
            remindersCreated += 1
        }

        const obsoleteRows = await loadObsoleteApplyTasks(reader, importMap, packageValue)
        if (input.prune && obsoleteRows.some((row) => row.ownerId !== ownerId)) {
            throw new Error('源任务映射包含不属于当前导入用户的记录，拒绝清理')
        }
        if (input.prune && obsoleteRows.some((row) => row.sourceUid !== row.sourceKey)) {
            throw new Error('源任务映射与本地来源标识不一致，拒绝清理')
        }
        let retained = 0
        let deleted = 0
        for (const row of obsoleteRows) {
            if (row.ownerId !== ownerId || row.deletedAt) {
                continue
            }
            if (!input.prune || !input.pruneConfirmed) {
                retained += 1
                continue
            }
            await manager.query(
                `UPDATE tasks SET deleted_at = ?, updated_at = ?, version = version + 1
                 WHERE id = ? AND deleted_at IS NULL`,
                [nowIso, nowIso, row.id],
            )
            await manager.query(
                `DELETE FROM reminder_fires WHERE task_id = ? AND state IN ('pending', 'failed')`,
                [row.id],
            )
            deleted += 1
        }

        return {
            plan,
            remindersCreated,
            reminderWarnings: plan.skip.reminders,
            prune: {
                requested: input.prune,
                confirmed: input.pruneConfirmed,
                retained,
                deleted,
            },
        }
    })
}
