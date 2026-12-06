import type { DataSource } from 'typeorm'
import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'
import { occurrencesBetween } from '../../../shared/recurrence'
import type { ReminderAnchor, ReminderChannel } from '../../../shared/types/reminders'
import { reminderChannelsSchema } from '../../../shared/validation/reminders'
import { uuidv7 } from '../../utils/id'

dayjs.extend(utc)
dayjs.extend(timezone)

const DAY_MS = 24 * 60 * 60 * 1000
const MATERIALIZE_DAYS = 30
const WINDOW_GRACE_MS = 60 * 1000
const ALL_DAY_REMINDER_HOUR = 9

export interface ReminderTaskRow {
    id: string
    status: string
    due_at: string | null
    due_tz: string | null
    scheduled_start: string | null
    tz: string | null
    rrule: string | null
    rrule_dtstart: string | null
    next_occurrence_at: string | null
    deleted_at: string | null
}

export interface ReminderRow {
    id: string
    task_id: string
    anchor: ReminderAnchor
    offset_seconds: number | null
    absolute_at: string | null
    channels: string
    enabled: boolean | number
}

export interface ReminderFireCandidate {
    reminderId: string
    taskId: string
    occurrenceAt: string
    channel: ReminderChannel
    fireAt: string
}

export interface MaterializeResult {
    deleted: number
    inserted: number
}

interface OccurrenceBase {
    occurrenceAt: string
    baseAt: string
}

function toIso(value: string): string | null {
    const milliseconds = Date.parse(value)
    return Number.isNaN(milliseconds) ? null : new Date(milliseconds).toISOString()
}

function parseChannels(raw: string): ReminderChannel[] {
    try {
        const parsed: unknown = JSON.parse(raw)
        const result = reminderChannelsSchema.safeParse(parsed)
        return result.success ? result.data : []
    } catch {
        return []
    }
}

function isAllDay(dueAt: string | null, dueTz: string | null): boolean {
    if (!dueAt || !dueTz) {
        return false
    }
    return dayjs(dueAt).tz(dueTz).format('HH:mm:ss') === '00:00:00'
}

function allDayReminderBase(occurrenceAt: string, timeZone: string): string {
    return dayjs(occurrenceAt)
        .tz(timeZone)
        .hour(ALL_DAY_REMINDER_HOUR)
        .minute(0)
        .second(0)
        .millisecond(0)
        .toISOString()
}

/**
 * 重复任务的 occurrence 从当前待完成项开始，向后展开到窗口末端。
 */
function recurringOccurrences(task: ReminderTaskRow, fromMs: number, toMs: number): string[] {
    if (!task.rrule || !task.rrule_dtstart) {
        return []
    }
    const zone = task.tz ?? 'UTC'
    const current = task.next_occurrence_at ?? task.due_at ?? task.rrule_dtstart
    const startMs = Math.max(fromMs, Date.parse(current))
    if (Number.isNaN(startMs) || startMs > toMs) {
        return []
    }
    return occurrencesBetween(
        task.rrule,
        task.rrule_dtstart,
        zone,
        new Date(startMs).toISOString(),
        new Date(toMs).toISOString(),
    )
}

function dueBases(task: ReminderTaskRow, fromMs: number, toMs: number): OccurrenceBase[] {
    const allDay = isAllDay(task.due_at, task.due_tz)
    const adjust = (occurrenceAt: string, baseAt: string): OccurrenceBase => ({
        occurrenceAt,
        baseAt: allDay && task.due_tz ? allDayReminderBase(baseAt, task.due_tz) : baseAt,
    })
    if (task.rrule && task.rrule_dtstart) {
        return recurringOccurrences(task, fromMs, toMs)
            .map((occurrenceAt) => adjust(occurrenceAt, occurrenceAt))
    }
    if (!task.due_at) {
        return []
    }
    return [adjust('', task.due_at)]
}

function scheduledBases(task: ReminderTaskRow, fromMs: number, toMs: number): OccurrenceBase[] {
    if (!task.scheduled_start) {
        return []
    }
    if (task.rrule && task.rrule_dtstart) {
        const reference = task.next_occurrence_at ?? task.due_at
        if (!reference) {
            return []
        }
        const delta = Date.parse(task.scheduled_start) - Date.parse(reference)
        if (Number.isNaN(delta)) {
            return []
        }
        return recurringOccurrences(task, fromMs, toMs).map((occurrenceAt) => ({
            occurrenceAt,
            baseAt: new Date(Date.parse(occurrenceAt) + delta).toISOString(),
        }))
    }
    return [{ occurrenceAt: '', baseAt: task.scheduled_start }]
}

/**
 * 计算某任务未来 30 天应存在的提醒 fire。
 *
 * 纯函数，便于单测；时间窗外的 fire 不生成。重复任务以当前 occurrence 为起点，
 * 非重复任务以空串占位 occurrence_at。
 */
export function buildReminderFireCandidates(
    task: ReminderTaskRow,
    reminders: ReminderRow[],
    now = new Date(),
): ReminderFireCandidate[] {
    if (task.deleted_at || task.status === 'done' || task.status === 'cancelled') {
        return []
    }
    const nowMs = now.getTime()
    const fromMs = nowMs - WINDOW_GRACE_MS
    const toMs = nowMs + MATERIALIZE_DAYS * DAY_MS
    const maxOffsetMs = reminders.reduce((max, reminder) => {
        const offset = reminder.offset_seconds ?? 0
        return Math.max(max, Math.abs(offset) * 1000)
    }, 0)
    const sourceFrom = fromMs - maxOffsetMs
    const sourceTo = toMs + maxOffsetMs
    const due = dueBases(task, sourceFrom, sourceTo)
    const scheduled = scheduledBases(task, sourceFrom, sourceTo)
    const candidates: ReminderFireCandidate[] = []

    for (const reminder of reminders) {
        if (!reminder.enabled) {
            continue
        }
        const channels = parseChannels(reminder.channels)
        if (channels.length === 0) {
            continue
        }
        const bases: Array<{ occurrenceAt: string, fireAt: string }> = []
        if (reminder.anchor === 'absolute') {
            if (reminder.absolute_at) {
                const fireAt = toIso(reminder.absolute_at)
                if (fireAt) {
                    bases.push({ occurrenceAt: '', fireAt })
                }
            }
        } else if (reminder.offset_seconds !== null) {
            const source = reminder.anchor === 'due' ? due : scheduled
            const offsetMs = reminder.offset_seconds * 1000
            for (const item of source) {
                const baseMs = Date.parse(item.baseAt)
                if (!Number.isNaN(baseMs)) {
                    bases.push({
                        occurrenceAt: item.occurrenceAt,
                        fireAt: new Date(baseMs + offsetMs).toISOString(),
                    })
                }
            }
        }

        for (const base of bases) {
            const fireMs = Date.parse(base.fireAt)
            if (Number.isNaN(fireMs) || fireMs < fromMs || fireMs > toMs) {
                continue
            }
            for (const channel of channels) {
                candidates.push({
                    reminderId: reminder.id,
                    taskId: task.id,
                    occurrenceAt: base.occurrenceAt,
                    channel,
                    fireAt: base.fireAt,
                })
            }
        }
    }
    return candidates
}

async function selectTask(dataSource: DataSource, taskId: string): Promise<ReminderTaskRow | null> {
    const rows = await dataSource.query(
        `SELECT id, status, due_at, due_tz, scheduled_start, tz, rrule, rrule_dtstart,
                next_occurrence_at, deleted_at
         FROM tasks WHERE id = ?`,
        [taskId],
    ) as ReminderTaskRow[]
    return rows[0] ?? null
}

/**
 * 重算单个任务的 pending fire；已发送、已确认或发送中的 fire 不回滚。
 */
export async function materializeRemindersForTask(
    dataSource: DataSource,
    taskId: string,
    options: { now?: Date } = {},
): Promise<MaterializeResult> {
    const task = await selectTask(dataSource, taskId)
    const now = options.now ?? new Date()
    return dataSource.transaction(async (manager) => {
        const countRows = await manager.query(
            'SELECT COUNT(*) AS count FROM reminder_fires WHERE task_id = ? AND state = \'pending\'',
            [taskId],
        ) as Array<{ count: number }>
        const deleted = Number(countRows[0]?.count ?? 0)
        await manager.query('DELETE FROM reminder_fires WHERE task_id = ? AND state = \'pending\'', [taskId])
        if (!task || task.deleted_at || task.status === 'done' || task.status === 'cancelled') {
            return { deleted, inserted: 0 }
        }
        const reminders = await manager.query(
            `SELECT id, task_id, anchor, offset_seconds, absolute_at, channels, enabled
             FROM reminders WHERE task_id = ? AND enabled = 1`,
            [taskId],
        ) as ReminderRow[]
        const candidates = buildReminderFireCandidates(task, reminders, now)
        if (candidates.length === 0) {
            return { deleted, inserted: 0 }
        }
        const existingRows = await manager.query(
            'SELECT reminder_id, occurrence_at, channel FROM reminder_fires WHERE task_id = ?',
            [taskId],
        ) as Array<{ reminder_id: string, occurrence_at: string, channel: string }>
        const existing = new Set(existingRows.map((row) => `${row.reminder_id}\u0000${row.occurrence_at}\u0000${row.channel}`))
        let inserted = 0
        for (const candidate of candidates) {
            const key = `${candidate.reminderId}\u0000${candidate.occurrenceAt}\u0000${candidate.channel}`
            if (existing.has(key)) {
                continue
            }
            await manager.query(
                `INSERT INTO reminder_fires (id, reminder_id, task_id, occurrence_at, channel, fire_at, state, attempts)
                 VALUES (?, ?, ?, ?, ?, ?, 'pending', 0)`,
                [uuidv7(), candidate.reminderId, candidate.taskId, candidate.occurrenceAt, candidate.channel, candidate.fireAt],
            )
            existing.add(key)
            inserted += 1
        }
        return { deleted, inserted }
    })
}

export async function materializeRemindersForTasks(
    dataSource: DataSource,
    taskIds: string[],
    options: { now?: Date } = {},
): Promise<MaterializeResult> {
    let deleted = 0
    let inserted = 0
    for (const taskId of new Set(taskIds)) {
        const result = await materializeRemindersForTask(dataSource, taskId, options)
        deleted += result.deleted
        inserted += result.inserted
    }
    return { deleted, inserted }
}
