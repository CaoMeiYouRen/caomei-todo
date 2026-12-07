import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'

dayjs.extend(utc)
dayjs.extend(timezone)

export interface ParsedIcsTask {
    uid: string
    summary: string
    description: string | null
    dueAt: string | null
    dueTz: string | null
    allDay: boolean
    rrule: string | null
    dtstart: string | null
    status: 'todo' | 'doing' | 'done' | 'cancelled'
    completedAt: string | null
    createdAt: string | null
    updatedAt: string | null
    importance: number
    tagNames: string[]
    hasAlarm: boolean
}

export interface IcsParseIssue {
    line: number
    message: string
}

export interface IcsParseResult {
    tasks: ParsedIcsTask[]
    issues: IcsParseIssue[]
}

interface IcsProperty {
    name: string
    params: Record<string, string>
    value: string
    line: number
}

function unfold(text: string): Array<{ line: string, lineNo: number }> {
    const raw = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
    const lines: Array<{ line: string, lineNo: number }> = []
    for (let index = 0; index < raw.length; index += 1) {
        const current = raw[index] ?? ''
        if (/^[ \t]/.test(current) && lines.length) {
            const previous = lines[lines.length - 1]
            if (previous) {
                previous.line += current.slice(1)
            }
            continue
        }
        lines.push({ line: current, lineNo: index + 1 })
    }
    return lines
}

function splitProperty(line: string): { head: string, value: string } | null {
    let quoted = false
    for (let index = 0; index < line.length; index += 1) {
        const char = line[index]
        if (char === '"') {
            quoted = !quoted
            continue
        }
        if (char === ':' && !quoted) {
            return { head: line.slice(0, index), value: line.slice(index + 1) }
        }
    }
    return null
}

function parseProperty(line: string, lineNo: number): IcsProperty | null {
    const split = splitProperty(line)
    if (!split) {
        return null
    }
    const [rawName, ...rawParams] = split.head.split(';')
    const name = (rawName ?? '').trim().toUpperCase()
    if (!name) {
        return null
    }
    const params: Record<string, string> = {}
    for (const rawParam of rawParams) {
        const index = rawParam.indexOf('=')
        if (index === -1) {
            continue
        }
        const key = rawParam.slice(0, index).trim().toUpperCase()
        let value = rawParam.slice(index + 1).trim()
        if (value.startsWith('"') && value.endsWith('"')) {
            value = value.slice(1, -1)
        }
        params[key] = value
    }
    return { name, params, value: split.value, line: lineNo }
}

function unescapeText(value: string): string {
    let result = ''
    for (let index = 0; index < value.length; index += 1) {
        const char = value[index]
        if (char !== '\\') {
            result += char
            continue
        }
        const next = value[index + 1]
        if (next === 'n' || next === 'N') {
            result += '\n'
            index += 1
        } else if (next === ',' || next === ';' || next === '\\') {
            result += next
            index += 1
        } else {
            result += char
        }
    }
    return result
}

function splitCategories(value: string): string[] {
    const parts: string[] = []
    let current = ''
    for (let index = 0; index < value.length; index += 1) {
        const char = value[index]
        if (char === '\\' && index + 1 < value.length) {
            current += char + (value[index + 1] ?? '')
            index += 1
            continue
        }
        if (char === ',') {
            parts.push(current)
            current = ''
            continue
        }
        current += char
    }
    parts.push(current)
    return parts
        .map((part) => unescapeText(part).trim())
        .filter(Boolean)
}

function resolveZone(params: Record<string, string>, fallback: string): string {
    const candidate = params.TZID
    if (!candidate) {
        return fallback
    }
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: candidate })
        return candidate
    } catch {
        return fallback
    }
}

function toIso(value: string, params: Record<string, string>, timeZone: string): { iso: string, allDay: boolean, timeZone: string } | null {
    const trimmed = value.trim()
    if (!trimmed) {
        return null
    }
    if (params.VALUE === 'DATE' || /^\d{8}$/.test(trimmed)) {
        if (!/^\d{8}$/.test(trimmed)) {
            return null
        }
        const date = `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`
        return {
            iso: dayjs.tz(`${date} 00:00:00`, timeZone).toISOString(),
            allDay: true,
            timeZone,
        }
    }
    if (/^\d{8}T\d{6}Z$/i.test(trimmed)) {
        const date = `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}T${trimmed.slice(9, 11)}:${trimmed.slice(11, 13)}:${trimmed.slice(13, 15)}Z`
        const parsed = new Date(date)
        return Number.isNaN(parsed.valueOf()) ? null : { iso: parsed.toISOString(), allDay: false, timeZone: 'UTC' }
    }
    if (/^\d{8}T\d{6}$/i.test(trimmed)) {
        const date = `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}T${trimmed.slice(9, 11)}:${trimmed.slice(11, 13)}:${trimmed.slice(13, 15)}`
        const zone = resolveZone(params, timeZone)
        return { iso: dayjs.tz(date, zone).toISOString(), allDay: false, timeZone: zone }
    }
    return null
}

function mapStatus(value: string | undefined): ParsedIcsTask['status'] {
    switch (value?.toUpperCase()) {
        case 'COMPLETED':
            return 'done'
        case 'CANCELLED':
            return 'cancelled'
        case 'IN-PROCESS':
        case 'INPROCESS':
            return 'doing'
        default:
            return 'todo'
    }
}

function mapImportance(value: string | undefined): number {
    const priority = Number(value)
    if (!Number.isFinite(priority)) {
        return 0
    }
    return priority >= 1 && priority <= 4 ? 1 : 0
}

/**
 * 尽力解析 VTODO；不支持的属性忽略，缺 UID / SUMMARY 的记录进入 issues。
 */
export function parseIcs(text: string, timeZone = 'UTC'): IcsParseResult {
    const tasks: ParsedIcsTask[] = []
    const issues: IcsParseIssue[] = []
    let current: Array<IcsProperty> | null = null
    let startLine = 0

    for (const { line, lineNo } of unfold(text)) {
        const trimmed = line.trim()
        if (!trimmed) {
            continue
        }
        const property = parseProperty(trimmed, lineNo)
        if (!property) {
            issues.push({ line: lineNo, message: '无法解析的属性行' })
            continue
        }
        if (property.name === 'BEGIN' && property.value.toUpperCase() === 'VTODO') {
            if (current) {
                issues.push({ line: startLine, message: 'VTODO 缺少 END:VTODO' })
            }
            current = []
            startLine = lineNo
            continue
        }
        if (property.name === 'END' && property.value.toUpperCase() === 'VTODO') {
            if (!current) {
                issues.push({ line: lineNo, message: '多余的 END:VTODO' })
                continue
            }
            const task = toTask(current, timeZone, issues)
            if (task) {
                tasks.push(task)
            }
            current = null
            continue
        }
        if (current) {
            current.push(property)
        }
    }
    if (current) {
        issues.push({ line: startLine, message: 'VTODO 缺少 END:VTODO' })
    }
    return { tasks, issues }
}

function toTask(properties: IcsProperty[], timeZone: string, issues: IcsParseIssue[]): ParsedIcsTask | null {
    const first = (name: string): IcsProperty | undefined => properties.find((property) => property.name === name)
    const uid = first('UID')?.value.trim()
    const summary = first('SUMMARY')
    if (!uid) {
        issues.push({ line: properties[0]?.line ?? 0, message: 'VTODO 缺少 UID' })
        return null
    }
    if (!summary) {
        issues.push({ line: properties[0]?.line ?? 0, message: `VTODO ${uid} 缺少 SUMMARY` })
        return null
    }
    const due = first('DUE')
    const dueValue = due ? toIso(due.value, due.params, timeZone) : null
    const start = first('DTSTART')
    const startValue = start ? toIso(start.value, start.params, timeZone) : null
    const completed = first('COMPLETED')
    const created = first('CREATED')
    const lastModified = first('LAST-MODIFIED')
    return {
        uid,
        summary: unescapeText(summary.value),
        description: first('DESCRIPTION') ? unescapeText(first('DESCRIPTION')!.value) : null,
        dueAt: dueValue?.iso ?? null,
        dueTz: dueValue ? dueValue.timeZone : null,
        allDay: dueValue?.allDay ?? false,
        rrule: first('RRULE')?.value.replace(/^RRULE:/i, '').trim() || null,
        dtstart: startValue?.iso ?? null,
        status: completed && mapStatus(first('STATUS')?.value) === 'todo' ? 'done' : mapStatus(first('STATUS')?.value),
        completedAt: completed ? toIso(completed.value, completed.params, timeZone)?.iso ?? null : null,
        createdAt: created ? toIso(created.value, created.params, timeZone)?.iso ?? null : null,
        updatedAt: lastModified ? toIso(lastModified.value, lastModified.params, timeZone)?.iso ?? null : null,
        importance: mapImportance(first('PRIORITY')?.value),
        tagNames: first('CATEGORIES') ? splitCategories(first('CATEGORIES')!.value) : [],
        hasAlarm: properties.some((property) => property.name === 'VALARM' || property.name === 'TRIGGER'),
    }
}
