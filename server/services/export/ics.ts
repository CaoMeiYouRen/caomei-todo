import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'
import type { ExportPackage } from '../../../shared/validation/export'

dayjs.extend(utc)
dayjs.extend(timezone)

function escapeText(value: string): string {
    return value
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
}

function foldLine(line: string): string[] {
    const encoder = new TextEncoder()
    if (encoder.encode(line).length <= 75) {
        return [line]
    }
    const chunks: string[] = []
    let current = ''
    let bytes = 0
    for (const char of line) {
        const size = encoder.encode(char).length
        if (bytes + size > 74) {
            chunks.push(current)
            current = ' '
            bytes = 1
        }
        current += char
        bytes += size
    }
    if (current) {
        chunks.push(current)
    }
    return chunks
}

function utcStamp(value: string): string {
    return dayjs(value).utc().format('YYYYMMDDTHHmmss[Z]')
}

function isAllDay(dueAt: string, dueTz: string | null): boolean {
    if (!dueTz) {
        return false
    }
    const local = dayjs(dueAt).tz(dueTz)
    return local.hour() === 0 && local.minute() === 0 && local.second() === 0
}

export interface IcsReminder {
    anchor: 'due' | 'scheduled_start' | 'absolute'
    offsetSeconds: number | null
    absoluteAt: string | null
}

function durationOf(seconds: number): string {
    const sign = seconds < 0 ? '-' : ''
    const total = Math.abs(seconds)
    if (total % 60 === 0) {
        return `${sign}PT${total / 60}M`
    }
    return `${sign}PT${total}S`
}

function alarmTrigger(task: ExportPackage['tasks'][number], reminder: IcsReminder): string | null {
    if (reminder.anchor === 'absolute') {
        return reminder.absoluteAt ? `TRIGGER;VALUE=DATE-TIME:${utcStamp(reminder.absoluteAt)}` : null
    }
    if (reminder.offsetSeconds === null) {
        return null
    }
    if (reminder.anchor === 'due') {
        if (!task.dueAt) {
            return null
        }
        return `TRIGGER;RELATED=END:${durationOf(reminder.offsetSeconds)}`
    }
    if (!task.scheduledStart) {
        return null
    }
    const fireAt = new Date(dayjs(task.scheduledStart).valueOf() - reminder.offsetSeconds * 1000).toISOString()
    return `TRIGGER;VALUE=DATE-TIME:${utcStamp(fireAt)}`
}

function statusOf(status: string): string {
    if (status === 'done') {
        return 'COMPLETED'
    }
    if (status === 'cancelled') {
        return 'CANCELLED'
    }
    if (status === 'doing' || status === 'blocked_on_agent' || status === 'awaiting_human') {
        return 'IN-PROCESS'
    }
    return 'NEEDS-ACTION'
}

export function buildIcs(
    pkg: ExportPackage,
    remindersByTask: ReadonlyMap<string, IcsReminder[]> = new Map(),
): string {
    const lines: string[] = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//caomei-todo//Todo//ZH-CN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
    ]
    for (const task of pkg.tasks) {
        const entries: string[] = [
            'BEGIN:VTODO',
            `UID:${task.id}@caomei-todo`,
            `DTSTAMP:${utcStamp(task.updatedAt || pkg.exportedAt)}`,
            `CREATED:${utcStamp(task.createdAt || pkg.exportedAt)}`,
            `LAST-MODIFIED:${utcStamp(task.updatedAt || pkg.exportedAt)}`,
            `SUMMARY:${escapeText(task.title)}`,
            `STATUS:${statusOf(task.status)}`,
            `PRIORITY:${task.importance > 0 ? 1 : 5}`,
        ]
        if (task.notes) {
            entries.push(`DESCRIPTION:${escapeText(task.notes)}`)
        }
        if (task.dueAt) {
            if (isAllDay(task.dueAt, task.dueTz)) {
                entries.push(`DUE;VALUE=DATE:${dayjs(task.dueAt).tz(task.dueTz ?? 'UTC').format('YYYYMMDD')}`)
            } else {
                entries.push(`DUE:${utcStamp(task.dueAt)}`)
            }
        }
        if (task.completedAt) {
            entries.push(`COMPLETED:${utcStamp(task.completedAt)}`)
        }
        if (task.rrule) {
            if (task.rruleDtstart) {
                entries.push(`DTSTART:${utcStamp(task.rruleDtstart)}`)
            }
            entries.push(`RRULE:${task.rrule.replace(/^RRULE:/i, '')}`)
        }
        if (task.tags.length) {
            entries.push(`CATEGORIES:${task.tags.map((tag) => escapeText(tag.name)).join(',')}`)
        }
        for (const reminder of remindersByTask.get(task.id) ?? []) {
            const trigger = alarmTrigger(task, reminder)
            if (!trigger) {
                continue
            }
            entries.push(
                'BEGIN:VALARM',
                'ACTION:DISPLAY',
                `DESCRIPTION:${escapeText(task.title)}`,
                trigger,
                'END:VALARM',
            )
        }
        entries.push('END:VTODO')
        lines.push(...entries)
    }
    lines.push('END:VCALENDAR')
    return `${lines.flatMap(foldLine).join('\r\n')}\r\n`
}
