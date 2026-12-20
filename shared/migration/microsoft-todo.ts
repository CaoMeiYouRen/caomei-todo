import type { ExportPackage } from '../validation/export'
import { firstOccurrence } from '../recurrence'
import {
    convertGraphRecurrence,
    graphDateTimeToIso,
    normalizeGraphTimeZone,
    type GraphPatternedRecurrence,
} from './microsoft-todo-recurrence'

export interface GraphDateTimeTimeZone {
    dateTime?: string
    timeZone?: string
}

export interface GraphChecklistItem {
    id?: string
    displayName?: string
    isChecked?: boolean
    createdDateTime?: string
    checkedDateTime?: string
}

export interface GraphTaskAttachment {
    id?: string
    name?: string
    contentType?: string
    size?: number
    contentBytes?: string
}

export interface GraphTodoTask {
    id?: string
    title?: string
    body?: { contentType?: string, content?: string } | null
    importance?: string
    status?: string
    dueDateTime?: GraphDateTimeTimeZone | null
    startDateTime?: GraphDateTimeTimeZone | null
    isReminderOn?: boolean
    reminderDateTime?: GraphDateTimeTimeZone | null
    recurrence?: GraphPatternedRecurrence | null
    completedDateTime?: GraphDateTimeTimeZone | null
    createdDateTime?: string
    lastModifiedDateTime?: string
    categories?: string[]
    checklistItems?: GraphChecklistItem[]
    hasAttachments?: boolean
    attachments?: GraphTaskAttachment[]
    linkedResources?: unknown[]
}

export interface GraphTodoList {
    id?: string
    displayName?: string
    isOwner?: boolean
    isShared?: boolean
    wellknownListName?: string
    tasks?: GraphTodoTask[]
}

export interface MicrosoftTodoRawBundle {
    account?: string
    exportedAt?: string
    lists: GraphTodoList[]
}

export interface MicrosoftTodoImportMap {
    version: 1
    source: 'microsoft-todo'
    account?: string
    lists: Record<string, string>
    tasks: Record<string, string>
    steps: Record<string, string>
    tags: Record<string, string>
    fingerprints: Record<string, string>
}

export interface MigrationWarning {
    code: string
    severity: 'warning' | 'info'
    source: string
    message: string
}

export interface ImportActionCount {
    create: number
    update: number
    unchanged: number
}

export interface MicrosoftTodoImportPlan {
    lists: ImportActionCount
    tasks: ImportActionCount
    steps: ImportActionCount
    tags: ImportActionCount
}

export interface MicrosoftTodoReminder {
    sourceListId: string
    sourceTaskId: string
    taskId: string
    anchor: 'absolute'
    absoluteAt: string
    channels: ['webpush']
    escalateAfterSeconds: number
    enabled: boolean
}

export interface MicrosoftTodoManifest {
    version: 1
    app: 'caomei-todo-mstodo-migration'
    generatedAt: string
    account: string
    raw: { lists: number, tasks: number, steps: number, attachments: number, skipped: number }
    normalized: { lists: number, tasks: number, steps: number, tags: number, reminders: number }
    plan: MicrosoftTodoImportPlan
    warnings: { total: number, warning: number, info: number }
    limitations: Array<{ code: string, message: string }>
}

export interface MicrosoftTodoConversionOptions {
    existingMap?: MicrosoftTodoImportMap
    idFactory?: (kind: MicrosoftTodoIdKind, sourceKey: string) => string
    now?: Date
    account?: string
    defaultTimeZone?: string
}

export interface MicrosoftTodoConversionResult {
    package: ExportPackage
    reminders: MicrosoftTodoReminder[]
    warnings: MigrationWarning[]
    plan: MicrosoftTodoImportPlan
    importMap: MicrosoftTodoImportMap
    manifest: MicrosoftTodoManifest
}

export type MicrosoftTodoIdKind = 'list' | 'task' | 'step' | 'tag'

export const MICROSOFT_TODO_LIMITATIONS = [
    { code: 'limitation_my_day', message: 'My Day 不在 Graph v1.0 To Do API 暴露，无法导入' },
    { code: 'limitation_groups', message: '列表分组不在 Graph v1.0 To Do API 暴露，无法导入' },
    { code: 'limitation_manual_sort', message: '任务与清单的手动排序不在 Graph v1.0 To Do API 暴露，按 API 返回顺序导入' },
    { code: 'limitation_shared_members', message: '共享清单只有 isShared，没有成员与角色信息，需要导入后手工重建' },
    { code: 'limitation_list_theme', message: '列表主题色与图标不在 Graph v1.0 To Do API 暴露，列表使用默认外观' },
    { code: 'limitation_trash', message: '回收站内容不在 Graph 导出范围' },
    { code: 'limitation_attachments', message: '附件内容下载未在本轮 CLI 自动执行；--from-graph 只读取 /attachments 元数据保留在 raw，内容下载留后续' },
] as const

const SORT_STEP = 1024
const DEFAULT_TAG_COLOR = null

export function createEmptyImportMap(account = 'me'): MicrosoftTodoImportMap {
    return {
        version: 1,
        source: 'microsoft-todo',
        account,
        lists: {},
        tasks: {},
        steps: {},
        tags: {},
        fingerprints: {},
    }
}

function isStringRecord(value: unknown): value is Record<string, string> {
    return typeof value === 'object'
        && value !== null
        && !Array.isArray(value)
        && Object.values(value).every((item) => typeof item === 'string')
}

/** 校验并复制 import-map；损坏的映射文件必须拒绝而不是静默重写。 */
export function normalizeImportMap(input: unknown, fallbackAccount = 'me'): MicrosoftTodoImportMap {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new Error('import-map 必须是 JSON 对象')
    }
    const value = input as Record<string, unknown>
    if (value.version !== 1 || value.source !== 'microsoft-todo') {
        throw new Error('import-map 需要 version=1 且 source=microsoft-todo')
    }
    if (!isStringRecord(value.lists) || !isStringRecord(value.tasks) || !isStringRecord(value.steps)
        || !isStringRecord(value.tags) || !isStringRecord(value.fingerprints)) {
        throw new Error('import-map 的 lists/tasks/steps/tags/fingerprints 必须是字符串映射')
    }
    return {
        version: 1,
        source: 'microsoft-todo',
        account: typeof value.account === 'string' ? value.account : fallbackAccount,
        lists: { ...value.lists },
        tasks: { ...value.tasks },
        steps: { ...value.steps },
        tags: { ...value.tags },
        fingerprints: { ...value.fingerprints },
    }
}

function hashText(value: string): string {
    let h1 = 0x811c9dc5
    let h2 = 0x9e3779b9
    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index)
        h1 ^= code
        h1 = Math.imul(h1, 0x01000193)
        h2 = Math.imul(h2 ^ code, 0x85ebca6b)
    }
    return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

function fingerprint(value: unknown): string {
    return hashText(JSON.stringify(value))
}

function decodeCodePoint(code: number, original: string): string {
    if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) {
        return original
    }
    try {
        return String.fromCodePoint(code)
    } catch {
        return original
    }
}

function decodeHtmlEntities(value: string): string {
    const named: Record<string, string> = {
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#39;': '\'',
        '&apos;': '\'',
        '&nbsp;': ' ',
    }
    return value
        .replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, (entity) => named[entity] ?? entity)
        .replace(/&#(\d+);/g, (entity, code: string) => decodeCodePoint(Number(code), entity))
        .replace(/&#x([0-9a-f]+);/gi, (entity, code: string) => decodeCodePoint(Number.parseInt(code, 16), entity))
}

const BLOCK_CLOSING_TAGS = ['p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const

/** 只转换 ASCII A-Z，保证索引与原字符串等长（避免 Unicode toLowerCase 长度变化）。 */
function asciiLower(value: string): string {
    let result = ''
    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index)
        result += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : value[index]
    }
    return result
}

function isTagAt(lower: string, index: number, name: string): boolean {
    const prefix = `<${name}`
    if (!lower.startsWith(prefix, index)) {
        return false
    }
    const next = lower[index + prefix.length]
    return next === undefined || next === '>' || next === '/' || next === ' ' || next === '\t' || next === '\n' || next === '\r' || next === '\f'
}

function skipTag(content: string, index: number): number {
    const end = content.indexOf('>', index + 1)
    return end === -1 ? content.length : end + 1
}

function skipElement(content: string, lower: string, index: number, name: string): number {
    let searchFrom = index + 1
    while (searchFrom < content.length) {
        const close = lower.indexOf(`</${name}`, searchFrom)
        if (close === -1) {
            return content.length
        }
        if (isTagAt(lower, close, `/${name}`)) {
            return skipTag(content, close)
        }
        searchFrom = close + 2
    }
    return content.length
}

export function graphBodyToText(content: string): string {
    const lower = asciiLower(content)
    let text = ''
    let index = 0
    while (index < content.length) {
        const char = content[index] ?? ''
        if (char !== '<') {
            text += char
            index += 1
            continue
        }
        if (lower.startsWith('<!--', index)) {
            const end = content.indexOf('-->', index + 4)
            index = end === -1 ? content.length : end + 3
            continue
        }
        if (isTagAt(lower, index, 'script')) {
            index = skipElement(content, lower, index, 'script')
            continue
        }
        if (isTagAt(lower, index, 'style')) {
            index = skipElement(content, lower, index, 'style')
            continue
        }
        if (isTagAt(lower, index, 'br')) {
            text += '\n'
            index = skipTag(content, index)
            continue
        }
        if (isTagAt(lower, index, 'li')) {
            text += '- '
            index = skipTag(content, index)
            continue
        }
        let closingBlock = false
        for (const tag of BLOCK_CLOSING_TAGS) {
            if (isTagAt(lower, index, `/${tag}`)) {
                closingBlock = true
                break
            }
        }
        if (closingBlock) {
            text += '\n'
            index = skipTag(content, index)
            continue
        }
        const nextCode = lower.charCodeAt(index + 1)
        const tagLike = (nextCode >= 97 && nextCode <= 122) || nextCode === 47 || nextCode === 33 || nextCode === 63
        if (tagLike && content.indexOf('>', index + 1) !== -1) {
            index = skipTag(content, index)
            continue
        }
        text += char
        index += 1
    }
    return decodeHtmlEntities(text)
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
}

function asStringList(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return []
    }
    return value.filter((item): item is string => typeof item === 'string')
}

function sourceKey(...parts: string[]): string {
    return parts.join(':')
}

function addAction(plan: ImportActionCount, key: keyof ImportActionCount): void {
    plan[key] += 1
}

function compareChecklistItems(a: GraphChecklistItem, b: GraphChecklistItem): number {
    const aTime = a.createdDateTime ? Date.parse(a.createdDateTime) : Number.NaN
    const bTime = b.createdDateTime ? Date.parse(b.createdDateTime) : Number.NaN
    if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && aTime !== bTime) {
        return aTime - bTime
    }
    return 0
}

function mapStatus(rawStatus: string | undefined, warnings: MigrationWarning[], source: string): {
    status: ExportPackage['tasks'][number]['status']
    tags: string[]
} {
    const status = rawStatus?.trim()
    switch (status) {
        case 'notStarted':
            return { status: 'todo', tags: [] }
        case 'inProgress':
            return { status: 'doing', tags: [] }
        case 'completed':
            return { status: 'done', tags: [] }
        case 'waitingOnOthers':
            warnings.push({ code: 'status_waiting_on_others', severity: 'warning', source, message: 'waitingOnOthers 映射为 todo，并附加标签 waiting' })
            return { status: 'todo', tags: ['waiting'] }
        case 'deferred':
            warnings.push({ code: 'status_deferred', severity: 'warning', source, message: 'deferred 映射为 todo，并附加标签 deferred' })
            return { status: 'todo', tags: ['deferred'] }
        case undefined:
        case '':
            return { status: 'todo', tags: [] }
        default:
            warnings.push({ code: 'unknown_status', severity: 'warning', source, message: `未知状态「${status}」按 todo 导入` })
            return { status: 'todo', tags: [] }
    }
}

function mapImportance(value: string | undefined, warnings: MigrationWarning[], source: string): number {
    const normalized = value?.trim().toLowerCase()
    if (normalized === 'high') {
        return 1
    }
    if (normalized === 'low') {
        warnings.push({ code: 'low_importance_flattened', severity: 'warning', source, message: 'low 重要度归并为普通（0），原值写入导入警告' })
    } else if (normalized && normalized !== 'normal') {
        warnings.push({ code: 'unknown_importance', severity: 'warning', source, message: `未知重要度「${value ?? ''}」按普通导入` })
    }
    return 0
}

function mapDateField(
    value: GraphDateTimeTimeZone | null | undefined,
    fieldName: string,
    fallbackTimeZone: string,
    warnings: MigrationWarning[],
    source: string,
): { iso: string | null, timeZone: string | null } {
    if (!value?.dateTime) {
        return { iso: null, timeZone: null }
    }
    const zone = normalizeGraphTimeZone(value.timeZone, fallbackTimeZone)
    if (zone.warning) {
        warnings.push({ code: zone.warning.code, severity: 'warning', source, message: `${fieldName}: ${zone.warning.message}` })
    }
    const iso = graphDateTimeToIso(value.dateTime, zone.timeZone, fallbackTimeZone)
    if (!iso) {
        warnings.push({ code: 'invalid_date', severity: 'warning', source, message: `${fieldName} 无法解析，已跳过` })
        return { iso: null, timeZone: null }
    }
    return { iso, timeZone: zone.timeZone }
}

function fallbackIso(value: string | undefined, nowIso: string): string {
    if (!value) {
        return nowIso
    }
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? nowIso : new Date(parsed).toISOString()
}

function nextRecurrence(dtstart: string, rrule: string, tz: string): string {
    try {
        return firstOccurrence(rrule, dtstart, tz) ?? dtstart
    } catch {
        return dtstart
    }
}

/**
 * 把 Graph To Do 原始导出转换为 caomei-todo JSON 导入包、提醒映射与幂等 import-map。
 *
 * 纯函数：不访问网络与数据库；外部 Graph 权限与真实账号由 CLI/用户前置完成。
 */
export function convertMicrosoftTodo(
    raw: MicrosoftTodoRawBundle,
    options: MicrosoftTodoConversionOptions = {},
): MicrosoftTodoConversionResult {
    if (!raw || !Array.isArray(raw.lists)) {
        throw new Error('原始导出缺少 lists 数组')
    }
    const now = options.now ?? new Date()
    const nowIso = now.toISOString()
    const defaultTimeZone = options.defaultTimeZone ?? 'UTC'
    const account = options.account ?? raw.account ?? 'me'
    const emptyMap = createEmptyImportMap(account)
    const existingMap = options.existingMap
        ? normalizeImportMap(options.existingMap, account)
        : emptyMap
    const idFactory = options.idFactory ?? ((kind, key) => `${kind}-${hashText(key)}`)
    const warnings: MigrationWarning[] = []
    const plan: MicrosoftTodoImportPlan = {
        lists: { create: 0, update: 0, unchanged: 0 },
        tasks: { create: 0, update: 0, unchanged: 0 },
        steps: { create: 0, update: 0, unchanged: 0 },
        tags: { create: 0, update: 0, unchanged: 0 },
    }
    const importMap: MicrosoftTodoImportMap = {
        version: 1,
        source: 'microsoft-todo',
        account,
        lists: { ...existingMap.lists },
        tasks: { ...existingMap.tasks },
        steps: { ...existingMap.steps },
        tags: { ...existingMap.tags },
        fingerprints: { ...existingMap.fingerprints },
    }
    const lists: ExportPackage['lists'] = []
    const tasks: ExportPackage['tasks'] = []
    const reminders: MicrosoftTodoReminder[] = []
    const tagsById = new Map<string, { id: string, name: string, color: null, taskCount: number }>()
    const listTaskCounts = new Map<string, { total: number, incomplete: number }>()
    const seenListIds = new Set<string>()
    let skipped = 0
    let rawTaskCount = 0
    let rawStepCount = 0
    let rawAttachmentCount = 0

    const ensureTag = (name: string): string => {
        const trimmed = name.trim()
        const existingId = importMap.tags[trimmed]
        if (existingId) {
            if (!tagsById.has(existingId)) {
                tagsById.set(existingId, { id: existingId, name: trimmed, color: DEFAULT_TAG_COLOR, taskCount: 0 })
            }
            return existingId
        }
        const id = idFactory('tag', `tag:${trimmed}`)
        importMap.tags[trimmed] = id
        tagsById.set(id, { id, name: trimmed, color: DEFAULT_TAG_COLOR, taskCount: 0 })
        return id
    }

    raw.lists.forEach((rawList, listIndex) => {
        const listId = rawList.id?.trim()
        if (!listId) {
            skipped += 1
            warnings.push({ code: 'list_missing_id', severity: 'warning', source: `list[${listIndex}]`, message: '清单缺少 id，已跳过' })
            return
        }
        if (seenListIds.has(listId)) {
            skipped += 1
            warnings.push({ code: 'duplicate_list', severity: 'warning', source: `list:${listId}`, message: '重复的清单源 id，已跳过' })
            return
        }
        seenListIds.add(listId)
        const listSource = `list:${listId}`
        let listName = rawList.displayName?.trim() ?? ''
        if (!listName) {
            listName = '(未命名清单)'
            warnings.push({ code: 'list_name_missing', severity: 'warning', source: listSource, message: '清单缺少名称，使用占位名称' })
        }
        if (listName.length > 120) {
            warnings.push({ code: 'list_name_truncated', severity: 'warning', source: listSource, message: '清单名称超过 120 字符，已截断' })
            listName = listName.slice(0, 120)
        }
        const mappedListId = importMap.lists[listId] ?? idFactory('list', `list:${listId}`)
        importMap.lists[listId] = mappedListId
        const listFingerprint = fingerprint({ name: listName, isShared: Boolean(rawList.isShared) })
        const previousListFingerprint = importMap.fingerprints[sourceKey('list', listId)]
        if (!existingMap.lists[listId]) {
            addAction(plan.lists, 'create')
        } else if (previousListFingerprint !== listFingerprint) {
            addAction(plan.lists, 'update')
        } else {
            addAction(plan.lists, 'unchanged')
        }
        importMap.fingerprints[sourceKey('list', listId)] = listFingerprint
        lists.push({
            id: mappedListId,
            name: listName,
            color: null,
            icon: null,
            groupId: null,
            sortOrder: listIndex * SORT_STEP,
            sortMode: 'manual',
            version: 0,
            totalTasks: 0,
            incompleteTasks: 0,
        })
        listTaskCounts.set(mappedListId, { total: 0, incomplete: 0 })
        if (rawList.isShared) {
            warnings.push({ code: 'shared_list_limited', severity: 'warning', source: listSource, message: '共享清单无成员/角色信息，需导入后手工重建' })
        }
        if (rawList.wellknownListName === 'flaggedEmails') {
            warnings.push({ code: 'flagged_emails_list', severity: 'warning', source: listSource, message: 'flaggedEmails 列表按普通清单导入' })
        }

        const seenTaskIds = new Set<string>()
        const rawTasks = Array.isArray(rawList.tasks) ? rawList.tasks : []
        rawTasks.forEach((rawTask, taskIndex) => {
            const taskId = rawTask.id?.trim()
            if (!taskId) {
                skipped += 1
                warnings.push({ code: 'task_missing_id', severity: 'warning', source: `${listSource}/task[${taskIndex}]`, message: '任务缺少 id，已跳过' })
                return
            }
            if (seenTaskIds.has(taskId)) {
                skipped += 1
                warnings.push({ code: 'duplicate_task', severity: 'warning', source: `${listSource}/task:${taskId}`, message: '重复的任务源 id，已跳过' })
                return
            }
            seenTaskIds.add(taskId)
            rawTaskCount += 1
            const taskSource = `${listSource}/task:${taskId}`
            const taskMapKey = sourceKey(listId, taskId)
            const mappedTaskId = importMap.tasks[taskMapKey] ?? idFactory('task', `task:${taskMapKey}`)
            importMap.tasks[taskMapKey] = mappedTaskId

            let title = rawTask.title?.trim() ?? ''
            if (!title) {
                title = '(无标题)'
                warnings.push({ code: 'task_title_missing', severity: 'warning', source: taskSource, message: '任务缺少标题，使用占位标题' })
            }
            if (title.length > 500) {
                warnings.push({ code: 'task_title_truncated', severity: 'warning', source: taskSource, message: '任务标题超过 500 字符，已截断' })
                title = title.slice(0, 500)
            }

            let notes: string | null = null
            const bodyContent = rawTask.body?.content
            if (typeof bodyContent === 'string' && bodyContent.trim()) {
                const contentType = rawTask.body?.contentType?.toLowerCase()
                const looksHtml = contentType === 'html' || /<[a-z][\s\S]*>/i.test(bodyContent)
                notes = looksHtml ? graphBodyToText(bodyContent) : decodeHtmlEntities(bodyContent).trim()
                if (looksHtml) {
                    warnings.push({ code: 'notes_html_sanitized', severity: 'info', source: taskSource, message: 'HTML 备注已转换为纯文本，原文保留在 raw 导出' })
                }
                if (notes && notes.length > 20_000) {
                    notes = notes.slice(0, 20_000)
                    warnings.push({ code: 'notes_truncated', severity: 'warning', source: taskSource, message: '备注超过 20000 字符，已截断' })
                }
                if (!notes) {
                    notes = null
                }
            }

            const mappedStatus = mapStatus(rawTask.status, warnings, taskSource)
            const importance = mapImportance(rawTask.importance, warnings, taskSource)
            const due = mapDateField(rawTask.dueDateTime, 'dueDateTime', defaultTimeZone, warnings, taskSource)
            const start = mapDateField(rawTask.startDateTime, 'startDateTime', defaultTimeZone, warnings, taskSource)
            const completed = mapDateField(rawTask.completedDateTime, 'completedDateTime', defaultTimeZone, warnings, taskSource)
            const createdAt = fallbackIso(rawTask.createdDateTime, nowIso)
            const updatedAt = fallbackIso(rawTask.lastModifiedDateTime, createdAt)

            let rrule: string | null = null
            let rruleDtstart: string | null = null
            let tz: string | null = null
            let nextOccurrenceAt: string | null = null
            if (rawTask.recurrence) {
                const converted = convertGraphRecurrence(rawTask.recurrence, { defaultTimeZone })
                for (const warning of converted.warnings) {
                    warnings.push({
                        code: warning.code,
                        severity: 'warning',
                        source: taskSource,
                        message: warning.message,
                    })
                }
                if (converted.recurrence) {
                    rrule = converted.recurrence.rrule
                    rruleDtstart = converted.recurrence.rruleDtstart
                    tz = converted.recurrence.tz
                    nextOccurrenceAt = nextRecurrence(rruleDtstart, rrule, tz)
                }
            }
            const dueAt = due.iso ?? (nextOccurrenceAt && rrule ? nextOccurrenceAt : null)
            const dueTz = due.timeZone ?? (rrule ? tz : null)
            if (!dueAt && rawTask.dueDateTime) {
                // mapDateField 已写警告，避免重复。
            }

            const reminder: MicrosoftTodoReminder | null = (() => {
                if (!rawTask.isReminderOn) {
                    return null
                }
                if (!rawTask.reminderDateTime?.dateTime) {
                    warnings.push({ code: 'reminder_missing_time', severity: 'warning', source: taskSource, message: 'isReminderOn=true 但没有 reminderDateTime，已跳过提醒' })
                    return null
                }
                const absolute = mapDateField(rawTask.reminderDateTime, 'reminderDateTime', defaultTimeZone, warnings, taskSource)
                if (!absolute.iso) {
                    return null
                }
                const mapped: MicrosoftTodoReminder = {
                    sourceListId: listId,
                    sourceTaskId: taskId,
                    taskId: mappedTaskId,
                    anchor: 'absolute',
                    absoluteAt: absolute.iso,
                    channels: ['webpush'],
                    escalateAfterSeconds: 300,
                    enabled: true,
                }
                reminders.push(mapped)
                return mapped
            })()

            const rawSteps = Array.isArray(rawTask.checklistItems) ? [...rawTask.checklistItems] : []
            rawSteps.sort(compareChecklistItems)
            const seenStepIds = new Set<string>()
            const steps: ExportPackage['tasks'][number]['steps'] = []
            rawSteps.forEach((rawStep, stepIndex) => {
                rawStepCount += 1
                const sourceStepId = rawStep.id?.trim() || `step-${stepIndex}`
                if (!rawStep.id?.trim()) {
                    warnings.push({ code: 'step_missing_id', severity: 'warning', source: taskSource, message: `步骤 ${stepIndex + 1} 缺少 id，使用顺序占位 id` })
                }
                if (seenStepIds.has(sourceStepId)) {
                    skipped += 1
                    warnings.push({ code: 'duplicate_step', severity: 'warning', source: taskSource, message: `重复的步骤源 id「${sourceStepId}」，已跳过` })
                    return
                }
                seenStepIds.add(sourceStepId)
                const stepKey = sourceKey(taskMapKey, sourceStepId)
                const mappedStepId = importMap.steps[stepKey] ?? idFactory('step', `step:${stepKey}`)
                importMap.steps[stepKey] = mappedStepId
                let stepTitle = rawStep.displayName?.trim() ?? ''
                if (!stepTitle) {
                    stepTitle = '(未命名步骤)'
                    warnings.push({ code: 'step_title_missing', severity: 'warning', source: taskSource, message: `步骤 ${sourceStepId} 缺少标题，使用占位标题` })
                }
                if (stepTitle.length > 500) {
                    stepTitle = stepTitle.slice(0, 500)
                    warnings.push({ code: 'step_title_truncated', severity: 'warning', source: taskSource, message: `步骤 ${sourceStepId} 标题超过 500 字符，已截断` })
                }
                const done = Boolean(rawStep.isChecked)
                const stepFingerprint = fingerprint({ title: stepTitle, done, order: stepIndex })
                const previousStepFingerprint = importMap.fingerprints[sourceKey('step', stepKey)]
                if (!existingMap.steps[stepKey]) {
                    addAction(plan.steps, 'create')
                } else if (previousStepFingerprint !== stepFingerprint) {
                    addAction(plan.steps, 'update')
                } else {
                    addAction(plan.steps, 'unchanged')
                }
                importMap.fingerprints[sourceKey('step', stepKey)] = stepFingerprint
                steps.push({
                    id: mappedStepId,
                    title: stepTitle,
                    done,
                    sortOrder: stepIndex * SORT_STEP,
                })
            })

            const categoryNames = asStringList(rawTask.categories).map((item) => item.trim()).filter(Boolean)
            const tagNames = [...new Set([...categoryNames, ...mappedStatus.tags])]
            const taskTags = tagNames.map((name) => {
                const tagId = ensureTag(name)
                const tag = tagsById.get(tagId) ?? { id: tagId, name, color: DEFAULT_TAG_COLOR, taskCount: 0 }
                tagsById.set(tagId, { ...tag, taskCount: tag.taskCount + 1 })
                return { id: tag.id, name: tag.name, color: DEFAULT_TAG_COLOR, taskCount: tag.taskCount + 1 }
            })

            const attachments = Array.isArray(rawTask.attachments) ? rawTask.attachments : []
            rawAttachmentCount += attachments.length
            if (rawTask.hasAttachments || attachments.length > 0) {
                warnings.push({
                    code: 'attachments_deferred',
                    severity: 'warning',
                    source: taskSource,
                    message: `检测到 ${Math.max(attachments.length, rawTask.hasAttachments ? 1 : 0)} 个附件引用；本轮未自动下载附件内容，原始数据保留在 raw 导出`,
                })
            }
            if (Array.isArray(rawTask.linkedResources) && rawTask.linkedResources.length > 0) {
                warnings.push({ code: 'linked_resources_not_mapped', severity: 'info', source: taskSource, message: 'linkedResources 保留在 raw 导出，未映射为任务字段' })
            }

            const taskFingerprint = fingerprint({
                listId,
                title,
                notes,
                status: mappedStatus.status,
                importance,
                dueAt,
                dueTz,
                scheduledStart: start.iso,
                scheduledEnd: null,
                rrule,
                rruleDtstart,
                tz,
                nextOccurrenceAt,
                completedAt: completed.iso,
                steps: steps.map((step) => ({ title: step.title, done: step.done, order: step.sortOrder })),
                tags: tagNames,
                reminderAt: reminder?.absoluteAt ?? null,
            })
            const previousTaskFingerprint = importMap.fingerprints[sourceKey('task', taskMapKey)]
            if (!existingMap.tasks[taskMapKey]) {
                addAction(plan.tasks, 'create')
            } else if (previousTaskFingerprint !== taskFingerprint) {
                addAction(plan.tasks, 'update')
            } else {
                addAction(plan.tasks, 'unchanged')
            }
            importMap.fingerprints[sourceKey('task', taskMapKey)] = taskFingerprint

            const task: ExportPackage['tasks'][number] = {
                id: mappedTaskId,
                listId: mappedListId,
                title,
                notes,
                status: mappedStatus.status,
                importance,
                dueAt,
                dueTz,
                scheduledStart: start.iso,
                scheduledEnd: null,
                myDayOn: null,
                rrule,
                rruleDtstart,
                tz,
                nextOccurrenceAt,
                sortOrder: taskIndex * SORT_STEP,
                version: 0,
                createdAt,
                updatedAt,
                completedAt: mappedStatus.status === 'done' ? completed.iso : null,
                assigneeType: null,
                assigneeId: null,
                steps,
                tags: taskTags,
            }
            tasks.push(task)
            const counts = listTaskCounts.get(mappedListId) ?? { total: 0, incomplete: 0 }
            counts.total += 1
            if (task.status !== 'done' && task.status !== 'cancelled') {
                counts.incomplete += 1
            }
            listTaskCounts.set(mappedListId, counts)
        })
    })

    for (const list of lists) {
        const counts = listTaskCounts.get(list.id)
        if (counts) {
            list.totalTasks = counts.total
            list.incompleteTasks = counts.incomplete
        }
    }
    for (const limitation of MICROSOFT_TODO_LIMITATIONS) {
        warnings.push({
            code: limitation.code,
            severity: 'info',
            source: 'microsoft-todo',
            message: limitation.message,
        })
    }
    const tags = [...tagsById.values()]
    for (const tag of tags) {
        addAction(plan.tags, existingMap.tags[tag.name] ? 'unchanged' : 'create')
    }
    const exportedPackage: ExportPackage = {
        version: 1,
        app: 'caomei-todo',
        exportedAt: nowIso,
        lists,
        groups: [],
        tasks,
        tags,
    }
    const warningCount = warnings.filter((item) => item.severity === 'warning').length
    const infoCount = warnings.length - warningCount
    const manifest: MicrosoftTodoManifest = {
        version: 1,
        app: 'caomei-todo-mstodo-migration',
        generatedAt: nowIso,
        account,
        raw: {
            lists: raw.lists.length,
            tasks: rawTaskCount,
            steps: rawStepCount,
            attachments: rawAttachmentCount,
            skipped,
        },
        normalized: {
            lists: lists.length,
            tasks: tasks.length,
            steps: tasks.reduce((sum, task) => sum + task.steps.length, 0),
            tags: tags.length,
            reminders: reminders.length,
        },
        plan,
        warnings: { total: warnings.length, warning: warningCount, info: infoCount },
        limitations: [...MICROSOFT_TODO_LIMITATIONS],
    }
    return {
        package: exportedPackage,
        reminders,
        warnings,
        plan,
        importMap,
        manifest,
    }
}
