import { exportPackageSchema, type ExportPackage } from '../validation/export'

type BoundaryTask = ExportPackage['tasks'][number]
type BoundaryList = ExportPackage['lists'][number]
type BoundaryStep = BoundaryTask['steps'][number]
type BoundaryTag = ExportPackage['tags'][number]
type BoundaryGroup = ExportPackage['groups'][number]

export interface BoundaryFixtureScenarios {
    emptyListIds: string[]
    singleTaskListIds: string[]
    twoDigitListIds: string[]
    threeDigitListIds: string[]
    groupedListIds: string[]
    ungroupedListIds: string[]
    emptyGroupIds: string[]
    completedOnlyListIds: string[]
    sharedListIds: string[]
    longNameListIds: string[]
    longTitleTaskIds: string[]
    multiTagTaskIds: string[]
    noTagTaskIds: string[]
    manyStepTaskIds: string[]
    counts: {
        lists: number
        groups: number
        tasks: number
        steps: number
        tags: number
        completedTasks: number
        emptyLists: number
    }
}

export interface BoundaryFixture {
    seed: string
    package: ExportPackage
    scenarios: BoundaryFixtureScenarios
}

export interface BoundaryFixtureOptions {
    seed?: string
    /** 默认 24；最少 20，满足「20+ 列表」边界。 */
    listCount?: number
    /** 固定时间基准，保证不同机器 / 时刻生成结果完全一致。 */
    now?: Date
}

const DEFAULT_SEED = 'boundary-default'
const DEFAULT_NOW = new Date('2026-12-24T00:00:00.000Z')
const TASK_COUNTS = [0, 1, 12, 105, 0, 1, 2, 3, 5, 8, 13, 21, 0, 1, 4, 7, 10, 15, 18, 20, 25, 30, 0, 1]
const LIST_COLORS = ['#c1121f', '#2563eb', '#059669', '#d97706', '#7c3aed', null]
const LIST_ICONS = ['📋', '🧪', '🌏', '📚', '✅', '🎯', '🧩', '🌱']
const LIST_SORT_MODES = ['manual', 'due', 'importance', 'alpha', 'created'] as const
const TAGS: Array<[string, string | null]> = [
    ['工作 Work', '#c1121f'],
    ['Personal 生活', '#2563eb'],
    ['urgent 紧急', '#d97706'],
    ['等待 waiting', '#7c3aed'],
    ['Deep Work 专注', '#059669'],
    ['学习 Learning', '#0891b2'],
    ['长期目标 Long-term Objectives 持续推进与复盘', null],
    ['这是一个接近标签长度上限的中文标签名称用于边界验证', '#db2777'],
    ['A long English tag name at 40 char limit', '#64748b'],
    ['follow-up', null],
    ['shopping 采购', '#16a34a'],
    ['research 调研', '#9333ea'],
    ['家庭 Family', '#e11d48'],
    ['边界 tag 14', null],
]

function hashSeed(text: string): number {
    let hash = 0x811c9dc5
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index)
        hash = Math.imul(hash, 0x01000193)
    }
    return hash >>> 0
}

function createRandom(seed: string): { next: () => number, int: (min: number, max: number) => number } {
    let state = hashSeed(seed) || 1
    const next = (): number => {
        state += 0x6d2b79f5
        let value = state
        value = Math.imul(value ^ (value >>> 15), value | 1)
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
        return ((value ^ (value >>> 14)) >>> 0) / 0x1_0000_0000
    }
    return {
        next,
        int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    }
}

function shortHash(seed: string, key: string): string {
    return hashSeed(`${seed}:${key}`).toString(16).padStart(8, '0')
}

function makeId(seed: string, kind: string, index: number): string {
    const hash = shortHash(seed, `${kind}:${index}`)
    return `${kind}-${String(index).padStart(5, '0')}-${hash}`
}

function repeatToLength(unit: string, length: number): string {
    if (length <= 0) {
        return ''
    }
    return unit.repeat(Math.ceil(length / unit.length)).slice(0, length)
}

function longChinese(prefix: string, totalLength: number): string {
    return `${prefix}${repeatToLength('边界测试数据长中文名称', totalLength)}`.slice(0, totalLength)
}

function longEnglish(prefix: string, totalLength: number): string {
    return `${prefix} ${repeatToLength('boundary long english name ', totalLength)}`.trim().slice(0, totalLength)
}

function isoDaysFrom(base: Date, days: number, hour = 9): string {
    return new Date(base.getTime() + days * 86_400_000 + hour * 3_600_000).toISOString()
}

function taskCountFor(listIndex: number): number {
    return TASK_COUNTS[listIndex] ?? (listIndex % 4)
}

function longTitleFor(seed: string, taskIndex: number, listIndex: number): string {
    if (taskIndex === 0 && listIndex === 1) {
        return longChinese('任务', 480)
    }
    if (taskIndex === 1 && listIndex === 1) {
        return longEnglish('Task', 480)
    }
    if (taskIndex % 37 === 0) {
        return longEnglish(`Task ${taskIndex}`, 240)
    }
    if (taskIndex % 41 === 0) {
        return longChinese(`任务 ${taskIndex} `, 240)
    }
    return `合成边界任务 ${listIndex}-${taskIndex} [${shortHash(seed, `title:${listIndex}:${taskIndex}`).slice(0, 4)}]`
}

function buildGroup(seed: string, index: number): BoundaryGroup {
    const id = makeId(seed, 'group', index)
    const names = [
        longChinese('工作分组 ', 80),
        longEnglish('Personal & Household', 80),
        'Emoji 分组 🚀 / 边界',
        longChinese('空分组 ', 60),
    ]
    return {
        id,
        name: names[index] ?? `分组 ${index + 1}`,
        sortOrder: index * 1024,
    }
}

function buildList(seed: string, index: number, groups: BoundaryGroup[]): { list: BoundaryList, groupId: string | null } {
    const id = makeId(seed, 'list', index)
    let longName = `边界清单 ${index + 1} ${['📋', '🧪', '🌏'][index % 3]}`
    if (index === 0) {
        longName = longChinese('清单 ', 119)
    } else if (index === 1) {
        longName = longEnglish('Boundary List', 119)
    } else if (index === 12) {
        longName = longChinese('空清单 ', 60)
    }
    const groupId = index < 18 && groups.length >= 3 ? groups[index % 3]!.id : null
    const list: BoundaryList = {
        id,
        name: longName,
        color: LIST_COLORS[index % LIST_COLORS.length] ?? null,
        icon: LIST_ICONS[index % LIST_ICONS.length] ?? null,
        groupId,
        sortOrder: index * 1024,
        sortMode: LIST_SORT_MODES[index % LIST_SORT_MODES.length]!,
        version: 1,
        totalTasks: taskCountFor(index),
        incompleteTasks: 0,
    }
    return { list, groupId }
}

function buildStep(seed: string, listIndex: number, taskIndex: number, stepIndex: number, sequence: number): BoundaryStep {
    const id = makeId(seed, 'step', sequence)
    const title = stepIndex === 0 && taskIndex === 0
        ? longChinese('步骤 ', 420)
        : `合成步骤 ${listIndex}-${taskIndex}-${stepIndex}`
    return {
        id,
        title,
        done: stepIndex % 3 === 0,
        sortOrder: stepIndex * 1024,
    }
}

/**
 * 固定 seed 的边界 fixture 生成器（纯函数，不读取文件 / 网络 / 真实 To Do 数据）。
 * 输出通过 exportPackageSchema 校验；共享场景通过 scenarios.sharedListIds 供测试 API 自行创建分享。
 */
export function generateBoundaryFixture(options: BoundaryFixtureOptions = {}): BoundaryFixture {
    const seed = (options.seed ?? DEFAULT_SEED).trim() || DEFAULT_SEED
    const listCount = Math.max(20, options.listCount ?? 24)
    const now = options.now ?? DEFAULT_NOW
    const random = createRandom(seed)
    const nowIso = now.toISOString()

    const groups = Array.from({ length: 4 }, (_, index) => buildGroup(seed, index))
    const tags: BoundaryTag[] = TAGS.map(([name, color], index) => ({
        id: makeId(seed, 'tag', index),
        name,
        color,
        taskCount: 0,
    }))

    const lists: BoundaryList[] = []
    const tasks: BoundaryTask[] = []
    const scenarios: BoundaryFixtureScenarios = {
        emptyListIds: [],
        singleTaskListIds: [],
        twoDigitListIds: [],
        threeDigitListIds: [],
        groupedListIds: [],
        ungroupedListIds: [],
        emptyGroupIds: [groups[3]!.id],
        completedOnlyListIds: [],
        sharedListIds: [],
        longNameListIds: [],
        longTitleTaskIds: [],
        multiTagTaskIds: [],
        noTagTaskIds: [],
        manyStepTaskIds: [],
        counts: { lists: 0, groups: groups.length, tasks: 0, steps: 0, tags: tags.length, completedTasks: 0, emptyLists: 0 },
    }

    let stepSequence = 0
    for (let listIndex = 0; listIndex < listCount; listIndex += 1) {
        const { list, groupId } = buildList(seed, listIndex, groups)
        const count = taskCountFor(listIndex)
        list.totalTasks = count
        if (groupId) {
            scenarios.groupedListIds.push(list.id)
        } else {
            scenarios.ungroupedListIds.push(list.id)
        }
        if (count === 0) {
            scenarios.emptyListIds.push(list.id)
            scenarios.counts.emptyLists += 1
        } else if (count === 1) {
            scenarios.singleTaskListIds.push(list.id)
        } else if (count >= 10 && count < 100) {
            scenarios.twoDigitListIds.push(list.id)
        } else if (count >= 100) {
            scenarios.threeDigitListIds.push(list.id)
        }
        if (listIndex === 0 || listIndex === 1) {
            scenarios.longNameListIds.push(list.id)
        }
        if ([6, 7, 8].includes(listIndex)) {
            scenarios.sharedListIds.push(list.id)
        }
        if (listIndex === 7) {
            scenarios.completedOnlyListIds.push(list.id)
        }

        let incomplete = 0
        for (let taskIndex = 0; taskIndex < count; taskIndex += 1) {
            const taskId = makeId(seed, 'task', listIndex * 1000 + taskIndex)
            const title = longTitleFor(seed, taskIndex, listIndex)
            const isLongTitle = title.length > 100
            let status: BoundaryTask['status'] = 'todo'
            if (listIndex === 7) {
                status = 'done'
            } else if (taskIndex % 7 === 0) {
                status = 'done'
            } else if (taskIndex % 19 === 0) {
                status = 'cancelled'
            } else if (taskIndex % 23 === 0) {
                status = 'doing'
            } else if (taskIndex % 29 === 0) {
                status = 'blocked_on_agent'
            } else if (taskIndex % 31 === 0) {
                status = 'awaiting_human'
            }
            const completed = status === 'done' || status === 'cancelled'
            if (!completed) {
                incomplete += 1
            }
            if (completed) {
                scenarios.counts.completedTasks += 1
            }

            let stepCount = 0
            if (taskIndex % 11 === 0) {
                stepCount = 12
            } else if (taskIndex % 5 === 0) {
                stepCount = 2
            } else if (taskIndex % 3 === 0) {
                stepCount = 1
            }
            const steps: BoundaryStep[] = []
            for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
                steps.push(buildStep(seed, listIndex, taskIndex, stepIndex, stepSequence + stepIndex))
            }
            stepSequence += steps.length

            let taskTags: BoundaryTag[] = []
            if (taskIndex % 13 === 0) {
                taskTags = []
                scenarios.noTagTaskIds.push(taskId)
            } else if (taskIndex === 2) {
                taskTags = tags.slice(0, 5)
                scenarios.multiTagTaskIds.push(taskId)
            } else if (taskIndex % 9 === 0) {
                taskTags = tags.slice(0, 3)
                scenarios.multiTagTaskIds.push(taskId)
            } else if (taskIndex % 2 === 0) {
                taskTags = [tags[random.int(0, tags.length - 1)]!]
            }
            const tagObjects = taskTags.map((tag) => ({ id: tag.id, name: tag.name, color: tag.color }))

            const dueAt = taskIndex % 4 === 0 ? isoDaysFrom(now, (taskIndex % 21) - 7) : null
            let dueTz: string | null = null
            if (dueAt) {
                dueTz = taskIndex % 8 === 0 ? 'America/Los_Angeles' : 'Asia/Shanghai'
            }
            const scheduledStart = taskIndex % 6 === 0 ? isoDaysFrom(now, taskIndex % 10, 14) : null
            const scheduledEnd = scheduledStart ? isoDaysFrom(now, taskIndex % 10, 15) : null
            const myDayOn = taskIndex % 10 === 0 ? nowIso.slice(0, 10) : null
            const recurring = taskIndex % 41 === 0
            const rrule = recurring ? 'FREQ=WEEKLY;BYDAY=MO' : null
            const rruleDtstart = recurring ? nowIso : null
            const tz = recurring ? 'Asia/Shanghai' : null
            const nextOccurrenceAt = recurring ? isoDaysFrom(now, 1) : null
            let notes: string | null = null
            if (taskIndex === 3 && listIndex === 1) {
                notes = repeatToLength('合成备注 boundary notes 用于长文本边界；', 4000)
            } else if (taskIndex % 5 === 0) {
                notes = `合成备注 ${listIndex}-${taskIndex}`
            }
            if (isLongTitle) {
                scenarios.longTitleTaskIds.push(taskId)
            }
            if (stepCount >= 2) {
                scenarios.manyStepTaskIds.push(taskId)
            }

            const task: BoundaryTask = {
                id: taskId,
                listId: list.id,
                title,
                notes,
                status,
                importance: taskIndex % 3 === 0 ? 1 : 0,
                dueAt,
                dueTz,
                scheduledStart,
                scheduledEnd,
                myDayOn,
                rrule,
                rruleDtstart,
                tz,
                nextOccurrenceAt,
                sortOrder: taskIndex * 1024,
                version: completed ? 2 : 1,
                createdAt: isoDaysFrom(now, -(taskIndex % 30 + 1), 8),
                updatedAt: completed ? isoDaysFrom(now, -(taskIndex % 5), 10) : isoDaysFrom(now, -1, 9),
                completedAt: completed ? isoDaysFrom(now, -(taskIndex % 4), 11) : null,
                assigneeType: taskIndex % 29 === 0 && !completed ? 'agent' : null,
                assigneeId: taskIndex % 29 === 0 && !completed ? 'boundary-agent' : null,
                steps,
                tags: tagObjects,
            }
            for (const tag of taskTags) {
                tag.taskCount = (tag.taskCount ?? 0) + 1
            }
            tasks.push(task)
        }
        list.incompleteTasks = incomplete
        lists.push(list)
    }

    const packageValue: ExportPackage = {
        version: 1,
        app: 'caomei-todo',
        exportedAt: nowIso,
        lists,
        groups,
        tasks,
        tags,
    }
    const parsed = exportPackageSchema.safeParse(packageValue)
    if (!parsed.success) {
        const details = parsed.error.issues.slice(0, 5).map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ')
        throw new Error(`边界 fixture 不符合导出 schema：${details}`)
    }
    scenarios.counts.lists = lists.length
    scenarios.counts.tasks = tasks.length
    scenarios.counts.steps = stepSequence
    return { seed, package: parsed.data, scenarios }
}
