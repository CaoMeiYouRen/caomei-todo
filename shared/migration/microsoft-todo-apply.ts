import { exportPackageSchema, type ExportPackage } from '../validation/export'
import { isSameReminderSlot } from '../../lib/reminder-slot'
import {
    normalizeImportMap,
    type MicrosoftTodoImportMap,
    type MicrosoftTodoReminder,
    type MigrationWarning,
} from './microsoft-todo'

export interface ApplyActionCount {
    create: number
    update: number
    unchanged: number
}

export interface ApplySkipCounts {
    reminders: number
    attachments: number
}

export interface ApplyWarningCounts {
    total: number
    warning: number
    info: number
}

export interface ExistingReminderState {
    id: string
    taskId: string
    anchor: string
    offsetSeconds: number | null
    absoluteAt: string | null
    channels: string
    escalateAfterSeconds: number
    enabled: boolean
}

export interface MicrosoftTodoApplyPlan {
    lists: ApplyActionCount
    tasks: ApplyActionCount
    steps: ApplyActionCount
    tags: ApplyActionCount
    reminders: ApplyActionCount
    skip: ApplySkipCounts
    warnings: ApplyWarningCounts
}

export interface ExistingListState {
    name: string
    color: string | null
    icon: string | null
    groupId: string | null
    sortOrder: number
    sortMode: string
}

export interface ExistingTaskState {
    listId: string
    title: string
    notes: string | null
    status: string
    importance: number
    dueAt: string | null
    dueTz: string | null
    scheduledStart: string | null
    scheduledEnd: string | null
    myDayOn: string | null
    rrule: string | null
    rruleDtstart: string | null
    tz: string | null
    nextOccurrenceAt: string | null
    sortOrder: number
    completedAt: string | null
    assigneeType: string | null
    assigneeId: string | null
    tagIds: string[]
}

export interface ExistingStepState {
    taskId: string
    title: string
    done: boolean
    sortOrder: number
}

export interface ExistingTagState {
    name: string
    color: string | null
}

export interface ExistingApplyState {
    lists: Record<string, ExistingListState>
    tasks: Record<string, ExistingTaskState>
    steps: Record<string, ExistingStepState>
    tags: Record<string, ExistingTagState>
    reminders: ExistingReminderState[]
}

export interface ParsedApplyInput {
    packageValue: ExportPackage
    importMap: MicrosoftTodoImportMap
    reminders: MicrosoftTodoReminder[]
    warnings: MigrationWarning[]
    account: string
}

function normalizeNullable(value: unknown): string | null {
    return typeof value === 'string' && value.length > 0 ? value : null
}

function sameNullable(left: unknown, right: unknown): boolean {
    return normalizeNullable(left) === normalizeNullable(right)
}

function sameStringArray(left: string[], right: string[]): boolean {
    if (left.length !== right.length) {
        return false
    }
    const sortedLeft = [...left].sort()
    const sortedRight = [...right].sort()
    return sortedLeft.every((value, index) => value === sortedRight[index])
}

function assertUniqueIds(ids: string[], label: string): void {
    const seen = new Set<string>()
    for (const id of ids) {
        if (seen.has(id)) {
            throw new Error(`${label} ID 重复`)
        }
        seen.add(id)
    }
}

function assertMapped(ids: string[], mappedValues: Set<string>, label: string): void {
    for (const id of ids) {
        if (!mappedValues.has(id)) {
            throw new Error(`import-map 与导入包不一致：${label}映射缺失`)
        }
    }
}

function assertMapValues(record: Record<string, string>, label: string): void {
    const seen = new Set<string>()
    for (const value of Object.values(record)) {
        if (!value.trim()) {
            throw new Error(`import-map 的 ${label} 映射包含空值`)
        }
        if (seen.has(value)) {
            throw new Error(`import-map 的 ${label} 映射包含重复的本地 ID`)
        }
        seen.add(value)
    }
}

function assertFingerprints(
    record: Record<string, string>,
    packageIds: Set<string>,
    kind: 'list' | 'task' | 'step',
    fingerprints: Record<string, string>,
    label: string,
): void {
    for (const [sourceKey, mappedId] of Object.entries(record)) {
        if (!packageIds.has(mappedId)) {
            continue
        }
        const fingerprintKey = `${kind}:${sourceKey}`
        const fingerprint = fingerprints[fingerprintKey]
        if (!fingerprint?.trim()) {
            throw new Error(`import-map 缺少 ${label} 指纹映射`)
        }
        if (!/^[0-9a-f]{16}$/.test(fingerprint)) {
            throw new Error(`import-map 的 ${label} 指纹格式无效`)
        }
    }
}

function validateReminder(
    item: unknown,
    index: number,
    taskIds: Set<string>,
): string | null {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return `第 ${index + 1} 项无效`
    }
    const reminder = item as Record<string, unknown>
    if (reminder.anchor !== 'absolute') {
        return `第 ${index + 1} 项 anchor 必须为 absolute`
    }
    if (typeof reminder.taskId !== 'string' || !reminder.taskId) {
        return `第 ${index + 1} 项缺少 taskId`
    }
    if (!taskIds.has(reminder.taskId)) {
        return `第 ${index + 1} 项引用了导入包中不存在的任务`
    }
    if (typeof reminder.absoluteAt !== 'string'
        || Number.isNaN(Date.parse(reminder.absoluteAt))
        || new Date(reminder.absoluteAt).toISOString() !== reminder.absoluteAt) {
        return `第 ${index + 1} 项 absoluteAt 需要是 ISO UTC 时间`
    }
    if (!Array.isArray(reminder.channels) || reminder.channels.length !== 1 || reminder.channels[0] !== 'webpush') {
        return `第 ${index + 1} 项 channels 当前只支持 ['webpush']`
    }
    if (typeof reminder.sourceListId !== 'string' || !reminder.sourceListId.trim()
        || typeof reminder.sourceTaskId !== 'string' || !reminder.sourceTaskId.trim()) {
        return `第 ${index + 1} 项缺少源键`
    }
    if (!Number.isInteger(reminder.escalateAfterSeconds) || (reminder.escalateAfterSeconds as number) < 0
        || (reminder.escalateAfterSeconds as number) > 86_400 || typeof reminder.enabled !== 'boolean') {
        return `第 ${index + 1} 项字段无效`
    }
    return null
}

/**
 * 提醒逐项校验：非法 / 缺字段只记录 warning 并跳过（不猜测、不写库）；
 * 同一任务同一时间点按 isSameReminderSlot 去重。
 */
function parseReminders(value: unknown, taskIds: Set<string>, warnings: MigrationWarning[]): MicrosoftTodoReminder[] {
    if (value === undefined || value === null) {
        return []
    }
    if (!Array.isArray(value)) {
        throw new Error('reminders.json 需要是数组')
    }
    const reminders: MicrosoftTodoReminder[] = []
    value.forEach((item, index) => {
        const issue = validateReminder(item, index, taskIds)
        if (issue) {
            warnings.push({
                code: 'reminder_invalid',
                severity: 'warning',
                source: `reminders[${index + 1}]`,
                message: `提醒${issue}，已跳过`,
            })
            return
        }
        const reminder = item as unknown as MicrosoftTodoReminder
        if (reminders.some((existing) => existing.taskId === reminder.taskId && isSameReminderSlot(existing, reminder))) {
            warnings.push({
                code: 'reminder_duplicate',
                severity: 'warning',
                source: `reminders[${index + 1}]`,
                message: '同一任务同一时间点的重复提醒，已跳过',
            })
            return
        }
        reminders.push(reminder)
    })
    return reminders
}

function parseWarnings(value: unknown): MigrationWarning[] {
    if (value === undefined || value === null) {
        return []
    }
    if (!Array.isArray(value)) {
        throw new Error('warnings.json 需要是数组')
    }
    return value.map((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error(`warnings.json 第 ${index + 1} 项无效`)
        }
        const warning = item as Record<string, unknown>
        if (typeof warning.code !== 'string' || !warning.code
            || (warning.severity !== 'warning' && warning.severity !== 'info')
            || typeof warning.source !== 'string'
            || typeof warning.message !== 'string') {
            throw new Error(`warnings.json 第 ${index + 1} 项字段无效`)
        }
        if (warning.code === 'reminder_invalid' || warning.code === 'reminder_duplicate') {
            throw new Error(`warnings.json 第 ${index + 1} 项使用了保留 code：${warning.code}`)
        }
        return {
            code: warning.code,
            severity: warning.severity,
            source: warning.source,
            message: warning.message,
        }
    })
}

/**
 * 校验导入包、import-map、提醒与警告文件；失败即拒绝，不静默重建或猜测。
 * 错误信息只包含索引 / 字段路径 / 数量，不输出任务标题、备注等真实内容。
 */
export function parseMicrosoftTodoApplyInput(input: {
    packageValue: unknown
    importMapValue: unknown
    remindersValue?: unknown
    warningsValue?: unknown
    account?: string
}): ParsedApplyInput {
    const parsedPackage = exportPackageSchema.safeParse(input.packageValue)
    if (!parsedPackage.success) {
        const details = parsedPackage.error.issues
            .slice(0, 5)
            .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
            .join('; ')
        throw new Error(`导入包校验失败：${details}`)
    }
    const packageValue = parsedPackage.data
    const listIds = packageValue.lists.map((list) => list.id)
    const taskIds = packageValue.tasks.map((task) => task.id)
    const tagIds = packageValue.tags.map((tag) => tag.id)
    const groupIds = packageValue.groups.map((group) => group.id)
    const stepIds = packageValue.tasks.flatMap((task) => task.steps.map((step) => step.id))
    assertUniqueIds(listIds, '列表')
    assertUniqueIds(taskIds, '任务')
    assertUniqueIds(tagIds, '标签')
    assertUniqueIds(groupIds, '分组')
    assertUniqueIds(stepIds, '步骤')
    if (packageValue.groups.length > 0) {
        throw new Error('导入包包含列表分组，当前导入预检尚未支持分组')
    }

    const listIdSet = new Set(listIds)
    const tagIdSet = new Set(tagIds)
    const groupIdSet = new Set(groupIds)
    packageValue.lists.forEach((list, index) => {
        if (list.groupId && !groupIdSet.has(list.groupId)) {
            throw new Error(`列表 #${index + 1} 引用了不存在的分组`)
        }
    })
    packageValue.tasks.forEach((task, index) => {
        if (!listIdSet.has(task.listId)) {
            throw new Error(`任务 #${index + 1} 引用了不存在的列表`)
        }
        for (const tag of task.tags) {
            if (!tagIdSet.has(tag.id)) {
                throw new Error(`任务 #${index + 1} 引用了不存在的标签`)
            }
        }
    })

    const map = normalizeImportMap(input.importMapValue, input.account ?? 'me')
    if (input.account && map.account && map.account !== input.account) {
        throw new Error('import-map 账号与 --account 不一致')
    }
    assertMapValues(map.lists, '列表')
    assertMapValues(map.tasks, '任务')
    assertMapValues(map.steps, '步骤')
    assertMapValues(map.tags, '标签')
    assertMapped(listIds, new Set(Object.values(map.lists)), '列表')
    assertMapped(taskIds, new Set(Object.values(map.tasks)), '任务')
    assertMapped(stepIds, new Set(Object.values(map.steps)), '步骤')
    assertMapped(tagIds, new Set(Object.values(map.tags)), '标签')
    assertFingerprints(map.lists, new Set(listIds), 'list', map.fingerprints, '列表')
    assertFingerprints(map.tasks, new Set(taskIds), 'task', map.fingerprints, '任务')
    assertFingerprints(map.steps, new Set(stepIds), 'step', map.fingerprints, '步骤')

    const warnings = parseWarnings(input.warningsValue)
    const reminders = parseReminders(input.remindersValue, new Set(taskIds), warnings)
    return {
        packageValue,
        importMap: map,
        reminders,
        warnings,
        account: input.account ?? map.account ?? 'me',
    }
}

export function isSameExistingTag(current: ExistingTagState | undefined, tag: ExportPackage['tags'][number]): boolean {
    return Boolean(current && current.name === tag.name && sameNullable(current.color, tag.color))
}

export function isSameExistingList(current: ExistingListState | undefined, list: ExportPackage['lists'][number]): boolean {
    return Boolean(current
        && current.name === list.name
        && sameNullable(current.color, list.color)
        && sameNullable(current.icon, list.icon)
        && sameNullable(current.groupId, list.groupId)
        && current.sortOrder === list.sortOrder
        && current.sortMode === list.sortMode)
}

export function isSameExistingTask(current: ExistingTaskState | undefined, task: ExportPackage['tasks'][number]): boolean {
    return Boolean(current
        && current.listId === task.listId
        && current.title === task.title
        && sameNullable(current.notes, task.notes)
        && current.status === task.status
        && current.importance === task.importance
        && sameNullable(current.dueAt, task.dueAt)
        && sameNullable(current.dueTz, task.dueTz)
        && sameNullable(current.scheduledStart, task.scheduledStart)
        && sameNullable(current.scheduledEnd, task.scheduledEnd)
        && sameNullable(current.myDayOn, task.myDayOn)
        && sameNullable(current.rrule, task.rrule)
        && sameNullable(current.rruleDtstart, task.rruleDtstart)
        && sameNullable(current.tz, task.tz)
        && sameNullable(current.nextOccurrenceAt, task.nextOccurrenceAt)
        && current.sortOrder === task.sortOrder
        && sameNullable(current.completedAt, task.completedAt)
        && sameNullable(current.assigneeType, task.assigneeType)
        && sameNullable(current.assigneeId, task.assigneeId)
        && sameStringArray(current.tagIds, task.tags.map((tag) => tag.id)))
}

export function isSameExistingStep(current: ExistingStepState | undefined, step: ExportPackage['tasks'][number]['steps'][number]): boolean {
    return Boolean(current
        && current.title === step.title
        && current.done === step.done
        && current.sortOrder === step.sortOrder)
}

export function isSameReminderTaskTime(
    existing: ExistingReminderState,
    reminder: MicrosoftTodoReminder,
): boolean {
    return existing.taskId === reminder.taskId && isSameReminderSlot({
        anchor: existing.anchor as 'absolute' | 'due' | 'scheduled_start',
        offsetSeconds: existing.offsetSeconds,
        absoluteAt: existing.absoluteAt,
    }, reminder)
}

function countAction(existing: boolean, same: boolean): keyof ApplyActionCount {
    if (!existing) {
        return 'create'
    }
    return same ? 'unchanged' : 'update'
}

function increment(counts: ApplyActionCount, action: keyof ApplyActionCount): void {
    counts[action] += 1
}

/**
 * 以当前数据库中的已存在实体对比导入包，生成可解释的 create / update / unchanged 计划；
 * 无效 / 重复提醒与未下载附件分别计入 skip 与 warning，不伪装为已导入。
 */
export function buildMicrosoftTodoApplyPlan(
    packageValue: ExportPackage,
    existing: ExistingApplyState,
    reminders: MicrosoftTodoReminder[] = [],
    warnings: MigrationWarning[] = [],
): MicrosoftTodoApplyPlan {
    const plan: MicrosoftTodoApplyPlan = {
        lists: { create: 0, update: 0, unchanged: 0 },
        tasks: { create: 0, update: 0, unchanged: 0 },
        steps: { create: 0, update: 0, unchanged: 0 },
        tags: { create: 0, update: 0, unchanged: 0 },
        reminders: { create: 0, update: 0, unchanged: 0 },
        skip: {
            reminders: warnings.filter((warning) => warning.code === 'reminder_invalid' || warning.code === 'reminder_duplicate').length,
            attachments: warnings.filter((warning) => warning.code === 'attachments_deferred').length,
        },
        warnings: {
            total: warnings.length,
            warning: warnings.filter((warning) => warning.severity === 'warning').length,
            info: warnings.filter((warning) => warning.severity === 'info').length,
        },
    }

    for (const reminder of reminders) {
        const current = existing.reminders.find((row) => isSameReminderTaskTime(row, reminder))
        increment(plan.reminders, current ? 'unchanged' : 'create')
    }

    for (const tag of packageValue.tags) {
        const current = existing.tags[tag.id]
        increment(plan.tags, countAction(Boolean(current), isSameExistingTag(current, tag)))
    }

    for (const list of packageValue.lists) {
        const current = existing.lists[list.id]
        increment(plan.lists, countAction(Boolean(current), isSameExistingList(current, list)))
    }

    for (const task of packageValue.tasks) {
        const current = existing.tasks[task.id]
        increment(plan.tasks, countAction(Boolean(current), isSameExistingTask(current, task)))

        for (const step of task.steps) {
            const currentStep = existing.steps[step.id]
            if (currentStep && currentStep.taskId !== task.id) {
                throw new Error(`步骤 ${step.id} 的现有归属与导入包不一致`)
            }
            increment(plan.steps, countAction(Boolean(currentStep), isSameExistingStep(currentStep, step)))
        }
    }

    return plan
}

export function formatMicrosoftTodoApplyPlan(plan: MicrosoftTodoApplyPlan): string[] {
    const formatCounts = (label: string, counts: ApplyActionCount): string =>
        `${label}：create ${counts.create} / update ${counts.update} / unchanged ${counts.unchanged}`
    return [
        formatCounts('清单', plan.lists),
        formatCounts('任务', plan.tasks),
        formatCounts('步骤', plan.steps),
        formatCounts('标签', plan.tags),
        formatCounts('提醒', plan.reminders),
        `跳过：无效提醒 ${plan.skip.reminders} / 附件引用 ${plan.skip.attachments}（仅保留 warning，不下载内容）`,
        `警告：共 ${plan.warnings.total} 条（warning ${plan.warnings.warning} / info ${plan.warnings.info}）`,
    ]
}
