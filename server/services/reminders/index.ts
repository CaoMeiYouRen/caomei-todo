import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { ReminderDto } from '../../../shared/types/reminders'
import type { CreateReminderInput, UpdateReminderInput } from '../../../shared/validation/reminders'
import { uuidv7 } from '../../utils/id'
import { logChange } from '../sync/change-log'
import { editorListParams, editorListSql, getTaskAccess } from '../lists/access'
import { parseReminderChannels, serializeReminderChannels } from './channels'
import { materializeRemindersForTask, type ReminderRow } from './materialize'

export interface ReminderReceiver {
    userId: string
    source: 'assignee' | 'owner'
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

function normalizeNullableTimestamp(value: string | null | undefined): string | null {
    if (value === null || value === undefined) {
        return null
    }
    return new Date(value).toISOString()
}

function assertAnchor(anchor: string, offsetSeconds: number | null, absoluteAt: string | null): void {
    if (anchor === 'absolute') {
        if (!absoluteAt) {
            badRequest('绝对时间提醒需要 absoluteAt')
        }
        if (offsetSeconds !== null) {
            badRequest('绝对时间提醒不能设置偏移量')
        }
        return
    }
    if (offsetSeconds === null) {
        badRequest('相对提醒需要 offsetSeconds')
    }
    if (absoluteAt) {
        badRequest('相对提醒不能设置绝对时间')
    }
}

export function mapReminder(row: ReminderRow): ReminderDto {
    return {
        id: row.id,
        taskId: row.task_id,
        anchor: row.anchor,
        offsetSeconds: row.offset_seconds === null ? null : Number(row.offset_seconds),
        absoluteAt: row.absolute_at,
        channels: parseReminderChannels(row.channels),
        escalateAfterSeconds: Number(row.escalate_after_seconds ?? 300),
        enabled: Boolean(row.enabled),
        createdAt: row.created_at ?? '',
        updatedAt: row.updated_at ?? '',
    }
}

async function selectReminder(dataSource: DataSource, reminderId: string): Promise<ReminderDto> {
    const rows = await dataSource.query(
        `SELECT id, task_id, anchor, offset_seconds, absolute_at, channels, escalate_after_seconds, enabled,
                created_at, updated_at
         FROM reminders WHERE id = ?`,
        [reminderId],
    ) as ReminderRow[]
    const row = rows[0]
    if (!row) {
        notFound('提醒不存在')
    }
    return mapReminder(row)
}

async function selectReminderForTask(dataSource: DataSource, taskId: string, reminderId: string): Promise<ReminderRow> {
    const rows = await dataSource.query(
        `SELECT id, task_id, anchor, offset_seconds, absolute_at, channels, escalate_after_seconds, enabled,
                created_at, updated_at
         FROM reminders WHERE id = ? AND task_id = ? AND enabled = 1`,
        [reminderId, taskId],
    ) as ReminderRow[]
    const row = rows[0]
    if (!row) {
        notFound('提醒不存在')
    }
    return row
}

export async function listReminders(
    dataSource: DataSource,
    userId: string,
    taskId: string,
): Promise<ReminderDto[]> {
    await getTaskAccess(dataSource, userId, taskId, 'viewer')
    const rows = await dataSource.query(
        `SELECT id, task_id, anchor, offset_seconds, absolute_at, channels, escalate_after_seconds, enabled,
                created_at, updated_at
         FROM reminders WHERE task_id = ? AND enabled = 1
         ORDER BY created_at ASC`,
        [taskId],
    ) as ReminderRow[]
    return rows.map(mapReminder)
}

/**
 * 同一任务同一时间点只允许一条提醒；更新时排除自身。
 */
async function assertUniqueReminderSlot(
    dataSource: DataSource,
    taskId: string,
    slot: { anchor: string, offsetSeconds: number | null, absoluteAt: string | null },
    excludeId = '',
): Promise<void> {
    const { anchor, offsetSeconds, absoluteAt } = slot
    const rows: Array<{ id: string }> = await dataSource.query(
        `SELECT id FROM reminders
         WHERE task_id = ? AND anchor = ?
           AND COALESCE(offset_seconds, -1) = COALESCE(?, -1)
           AND COALESCE(absolute_at, '') = COALESCE(?, '')`,
        [taskId, anchor, offsetSeconds, absoluteAt],
    )
    if (rows.some((row) => row.id !== excludeId)) {
        throw createError({
            statusCode: 400,
            statusMessage: '同一时间已有提醒，可在该提醒上增减渠道',
            data: { code: 'reminder_duplicate' },
        })
    }
}

export async function createReminder(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    input: CreateReminderInput,
): Promise<ReminderDto> {
    await getTaskAccess(dataSource, userId, taskId, 'editor')
    const absoluteAt = normalizeNullableTimestamp(input.absoluteAt)
    assertAnchor(input.anchor, input.offsetSeconds ?? null, absoluteAt)
    await assertUniqueReminderSlot(dataSource, taskId, { anchor: input.anchor, offsetSeconds: input.offsetSeconds ?? null, absoluteAt })
    const id = uuidv7()
    const now = nowIso()
    await dataSource.query(
        `INSERT INTO reminders (id, task_id, anchor, offset_seconds, absolute_at, channels,
                                escalate_after_seconds, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            taskId,
            input.anchor,
            input.offsetSeconds ?? null,
            absoluteAt,
            serializeReminderChannels([...new Set(input.channels)]),
            input.escalateAfterSeconds,
            (input.enabled ?? true) ? 1 : 0,
            now,
            now,
        ],
    )
    const created = await selectReminder(dataSource, id)
    await logChange(dataSource, {
        entity: 'reminder',
        entityId: id,
        op: 'create',
        actorId: userId,
        payload: created,
    })
    await materializeRemindersForTask(dataSource, taskId)
    return created
}

export async function updateReminder(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    reminderId: string,
    input: UpdateReminderInput,
): Promise<ReminderDto> {
    await getTaskAccess(dataSource, userId, taskId, 'editor')
    const existing = await selectReminderForTask(dataSource, taskId, reminderId)
    const anchor = input.anchor ?? existing.anchor
    const offsetSeconds = input.offsetSeconds === undefined
        ? existing.offset_seconds
        : input.offsetSeconds
    const absoluteAt = input.absoluteAt === undefined
        ? existing.absolute_at
        : normalizeNullableTimestamp(input.absoluteAt)
    assertAnchor(anchor, offsetSeconds, absoluteAt)
    const channels = input.channels ? [...new Set(input.channels)] : parseReminderChannels(existing.channels)
    const escalateAfterSeconds = input.escalateAfterSeconds
        ?? Number(existing.escalate_after_seconds ?? 300)
    const enabled = input.enabled ?? Boolean(existing.enabled)
    await assertUniqueReminderSlot(dataSource, taskId, { anchor, offsetSeconds, absoluteAt }, reminderId)
    await dataSource.query(
        `UPDATE reminders
         SET anchor = ?, offset_seconds = ?, absolute_at = ?, channels = ?,
             escalate_after_seconds = ?, enabled = ?, updated_at = ?
         WHERE id = ?`,
        [
            anchor,
            offsetSeconds,
            absoluteAt,
            serializeReminderChannels(channels),
            escalateAfterSeconds,
            enabled ? 1 : 0,
            nowIso(),
            reminderId,
        ],
    )
    const updated = await selectReminder(dataSource, reminderId)
    await logChange(dataSource, {
        entity: 'reminder',
        entityId: reminderId,
        op: 'update',
        actorId: userId,
        payload: updated,
    })
    await materializeRemindersForTask(dataSource, taskId)
    return updated
}

/**
 * 提醒采用 enabled = 0 软删除：保留投递历史，pending fire 由重算取消。
 */
export async function deleteReminder(
    dataSource: DataSource,
    userId: string,
    taskId: string,
    reminderId: string,
): Promise<void> {
    await getTaskAccess(dataSource, userId, taskId, 'editor')
    const existing = await selectReminderForTask(dataSource, taskId, reminderId)
    await dataSource.query(
        'UPDATE reminders SET enabled = 0, updated_at = ? WHERE id = ?',
        [nowIso(), existing.id],
    )
    await logChange(dataSource, {
        entity: 'reminder',
        entityId: reminderId,
        op: 'delete',
        actorId: userId,
    })
    await materializeRemindersForTask(dataSource, taskId)
}

/**
 * 用户从通知或 App 内确认后回写 ack；重复 ack 幂等。
 */
export async function ackReminderFire(
    dataSource: DataSource,
    userId: string,
    fireId: string,
): Promise<void> {
    const rows = await dataSource.query(
        `SELECT f.id, f.reminder_id, f.occurrence_at, f.fire_at
         FROM reminder_fires f
         JOIN tasks t ON t.id = f.task_id
         JOIN lists l ON l.id = t.list_id
         WHERE f.id = ? AND ${editorListSql('l')}`,
        [fireId, ...editorListParams(userId)],
    ) as Array<{ id: string, reminder_id: string, occurrence_at: string, fire_at: string }>
    const fire = rows[0]
    if (!fire) {
        notFound('提醒不存在')
    }
    await dataSource.query(
        `UPDATE reminder_fires
         SET state = 'cancelled', next_attempt_at = NULL
         WHERE reminder_id = ? AND occurrence_at = ? AND fire_at > ?
           AND state IN ('pending', 'failed')`,
        [fire.reminder_id, fire.occurrence_at, fire.fire_at],
    )
    await dataSource.query(
        `UPDATE reminder_fires
         SET state = 'acked', acked_at = ?, next_attempt_at = NULL
         WHERE id = ? AND state NOT IN ('cancelled', 'skipped')`,
        [nowIso(), fireId],
    )
}

/**
 * 人类 assignee 优先；assignee 是 agent 或为空时回退到列表 owner。
 */
export async function resolveReminderReceiver(
    dataSource: DataSource,
    taskId: string,
): Promise<ReminderReceiver> {
    const rows = await dataSource.query(
        `SELECT t.assignee_type, t.assignee_id, l.owner_id
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE t.id = ? AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [taskId],
    ) as Array<{ assignee_type: string | null, assignee_id: string | null, owner_id: string }>
    const row = rows[0]
    if (!row) {
        notFound('任务不存在')
    }
    if (row.assignee_type === 'user' && row.assignee_id) {
        return { userId: row.assignee_id, source: 'assignee' }
    }
    return { userId: row.owner_id, source: 'owner' }
}
