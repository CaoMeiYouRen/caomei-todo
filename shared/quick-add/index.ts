export type QuickAddTokenType = 'date' | 'time' | 'repeat' | 'tag' | 'important'

export interface QuickAddToken {
    type: QuickAddTokenType
    start: number
    end: number
}

export interface ParsedQuickAdd {
    title: string
    dueAt: string | null
    dueTz: string | null
    rrule: string | null
    importance: number | null
    tagNames: string[]
    tokens: QuickAddToken[]
}

interface ParseOptions {
    now?: Date
    timeZone?: string
}

interface DateMatch {
    key: string
    index: number
    length: number
    date: Date
}

function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
}

function addDays(date: Date, days: number): Date {
    const next = new Date(date)
    next.setDate(next.getDate() + days)
    return next
}

function dateKey(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

function matchDate(text: string, now: Date): DateMatch | null {
    const relative: Array<[RegExp, number]> = [
        [/今天/, 0],
        [/明天/, 1],
        [/后天/, 2],
        [/大后天/, 3],
    ]
    for (const [pattern, offset] of relative) {
        const match = pattern.exec(text)
        if (match) {
            return {
                key: match[0],
                index: match.index,
                length: match[0].length,
                date: addDays(startOfDay(now), offset),
            }
        }
    }

    const weekdays = ['日', '一', '二', '三', '四', '五', '六']
    const nextWeek = /下(?:周|星期)([一二三四五六日天])/.exec(text)
    if (nextWeek) {
        const target = weekdays.indexOf(nextWeek[1] === '天' ? '日' : nextWeek[1] ?? '')
        if (target >= 0) {
            const today = startOfDay(now)
            const current = today.getDay()
            let delta = (7 - current + target) % 7
            if (delta === 0) {
                delta = 7
            }
            return {
                key: nextWeek[0],
                index: nextWeek.index,
                length: nextWeek[0].length,
                date: addDays(today, delta),
            }
        }
    }

    const monthDay = /(\d{1,2})月(\d{1,2})日/.exec(text)
    if (monthDay) {
        const date = new Date(now.getFullYear(), Number(monthDay[1]) - 1, Number(monthDay[2]))
        return { key: monthDay[0], index: monthDay.index, length: monthDay[0].length, date }
    }

    const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text)
    if (iso) {
        const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
        return { key: iso[0], index: iso.index, length: iso[0].length, date }
    }

    return null
}

interface RepeatMatch {
    key: string
    index: number
    length: number
    rrule: string
}

function matchRepeat(text: string): RepeatMatch | null {
    const patterns: Array<[RegExp, string]> = [
        [/(^|\s)(每天|每日)(?=\s|$)/, 'FREQ=DAILY'],
        [/(^|\s)(每周|每星期)(?=\s|$)/, 'FREQ=WEEKLY'],
        [/(^|\s)(每月)(?=\s|$)/, 'FREQ=MONTHLY'],
    ]
    for (const [pattern, rrule] of patterns) {
        const match = pattern.exec(text)
        const key = match?.[2]
        if (match && key) {
            const index = match.index + (match[1]?.length ?? 0)
            return { key, index, length: key.length, rrule }
        }
    }
    return null
}

interface TimeMatch {
    key: string
    index: number
    length: number
    hours: number
    minutes: number
}

function matchTime(text: string): TimeMatch | null {
    const pattern = /(上午|早上|中午|下午|晚上)?\s*(\d{1,2})\s*(?:点|:|：)(?:\s*(\d{1,2})\s*分?)?/
    const match = pattern.exec(text)
    if (!match) {
        return null
    }
    let hours = Number(match[2])
    const minutes = Number(match[3] ?? 0)
    if (Number.isNaN(hours) || Number.isNaN(minutes) || hours > 23 || minutes > 59) {
        return null
    }
    const meridiem = match[1]
    if ((meridiem === '下午' || meridiem === '晚上') && hours < 12) {
        hours += 12
    }
    if (meridiem === '中午' && hours < 11) {
        hours += 12
    }
    if (meridiem === '上午' || meridiem === '早上') {
        if (hours === 12) {
            hours = 0
        }
    }
    return {
        key: match[0],
        index: match.index,
        length: match[0].length,
        hours,
        minutes,
    }
}

function removeToken(text: string, token: string): string {
    return text.replace(token, ' ')
}

/**
 * 快速添加解析：日期 / 时间 / #标签 / !重要。
 *
 * `#名称` 作为标签处理；任务仍创建在当前列表，避免与列表名冲突。
 * 解析失败时保留原始标题，不阻塞创建。
 */
export function parseQuickAdd(input: string, options: ParseOptions = {}): ParsedQuickAdd {
    const original = input.trim()
    const now = options.now ?? new Date()
    const timeZone = options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC'
    const tokens: QuickAddToken[] = []

    let working = original
    let importance: number | null = null
    const importantMatch = /!重要|!高优先级|!important/i.exec(original)
    if (importantMatch) {
        importance = 1
        tokens.push({ type: 'important', start: importantMatch.index, end: importantMatch.index + importantMatch[0].length })
        working = working.replace(/!重要|!高优先级|!important/gi, ' ')
    }

    const tagNames: string[] = []
    for (const match of original.matchAll(/(?:^|\s)#([^\s#!，。；、]+)/g)) {
        const name = match[1] ?? ''
        if (!tagNames.some((item) => item.toLowerCase() === name.toLowerCase())) {
            tagNames.push(name)
        }
        const offset = match[0].startsWith(' ') ? 1 : 0
        tokens.push({ type: 'tag', start: match.index + offset, end: match.index + match[0].length })
    }
    working = working.replace(/(?:^|\s)#([^\s#!，。；、]+)/g, (full, name: string) => {
        if (!tagNames.some((item) => item.toLowerCase() === name.toLowerCase())) {
            tagNames.push(name)
        }
        return ' '
    })

    const dateMatch = matchDate(original, now)
    const timeMatch = matchTime(original)
    const repeatMatch = matchRepeat(original)

    if (dateMatch) {
        tokens.push({ type: 'date', start: dateMatch.index, end: dateMatch.index + dateMatch.length })
    }
    if (timeMatch) {
        tokens.push({ type: 'time', start: timeMatch.index, end: timeMatch.index + timeMatch.length })
    }
    if (repeatMatch) {
        tokens.push({ type: 'repeat', start: repeatMatch.index, end: repeatMatch.index + repeatMatch.length })
    }

    let dueAt: string | null = null
    if (dateMatch || timeMatch) {
        const base = dateMatch ? new Date(dateMatch.date) : startOfDay(now)
        if (timeMatch) {
            base.setHours(timeMatch.hours, timeMatch.minutes, 0, 0)
        }
        dueAt = base.toISOString()
        if (dateMatch) {
            working = removeToken(working, dateMatch.key)
        }
        if (timeMatch) {
            working = removeToken(working, timeMatch.key)
        }
    }
    if (repeatMatch) {
        working = removeToken(working, repeatMatch.key)
    }

    const title = working
        .replace(/\s+/g, ' ')
        .trim()

    return {
        title: title || original,
        dueAt,
        dueTz: dueAt ? timeZone : null,
        rrule: repeatMatch?.rrule ?? null,
        importance,
        tagNames,
        tokens: tokens.toSorted((left, right) => left.start - right.start),
    }
}

/**
 * 供 UI 展示解析结果摘要。
 */
export interface DescribeQuickAddOptions {
    dateFormatter?: (date: Date) => string
    importantLabel?: string
}

export function describeQuickAdd(parsed: ParsedQuickAdd, options: DescribeQuickAddOptions = {}): string[] {
    const parts: string[] = []
    if (parsed.dueAt) {
        const date = new Date(parsed.dueAt)
        parts.push(options.dateFormatter
            ? options.dateFormatter(date)
            : new Intl.DateTimeFormat('zh-CN', {
                month: 'numeric',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            }).format(date))
    }
    for (const tag of parsed.tagNames) {
        parts.push(`#${tag}`)
    }
    if (parsed.importance) {
        parts.push(options.importantLabel ?? '重要')
    }
    return parts
}

export { dateKey }
