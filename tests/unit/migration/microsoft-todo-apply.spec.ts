import { describe, expect, it } from 'vitest'
import {
    buildMicrosoftTodoApplyPlan,
    formatMicrosoftTodoApplyPlan,
    parseMicrosoftTodoApplyInput,
    type ExistingApplyState,
} from '../../../shared/migration/microsoft-todo-apply'
import { convertMicrosoftTodo, type MicrosoftTodoRawBundle, type MicrosoftTodoReminder } from '../../../shared/migration/microsoft-todo'
import type { ExportPackage } from '../../../shared/validation/export'

function syntheticRaw(): MicrosoftTodoRawBundle {
    return {
        account: 'fixture',
        lists: [
            {
                id: 'list-1',
                displayName: '合成清单',
                tasks: [
                    {
                        id: 'task-1',
                        title: '合成任务一',
                        body: { contentType: 'text', content: '<p>合成备注</p>' },
                        dueDateTime: { dateTime: '2026-12-10T09:00:00.0000000', timeZone: 'China Standard Time' },
                        isReminderOn: true,
                        reminderDateTime: { dateTime: '2026-12-10T08:30:00.0000000', timeZone: 'China Standard Time' },
                        checklistItems: [{ id: 'step-1', displayName: '合成步骤', isChecked: false }],
                        categories: ['合成标签'],
                        hasAttachments: true,
                        attachments: [{ id: 'att-1', name: 'synthetic.txt' }],
                    },
                    { id: 'task-2', title: '合成任务二' },
                ],
            },
        ],
    }
}

function convertedFixture() {
    const local = new Map<string, string>()
    let seed = 0
    return convertMicrosoftTodo(syntheticRaw(), {
        now: new Date('2026-12-24T00:00:00.000Z'),
        account: 'fixture',
        idFactory: (kind, key) => {
            const cached = local.get(key)
            if (cached) {
                return cached
            }
            seed += 1
            const id = `${kind}-${String(seed).padStart(4, '0')}`
            local.set(key, id)
            return id
        },
    })
}

function existingFromPackage(pkg: ExportPackage, reminders: MicrosoftTodoReminder[] = []): ExistingApplyState {
    return {
        reminders: reminders.map((reminder, index) => ({
            id: `reminder-${index + 1}`,
            taskId: reminder.taskId,
            anchor: reminder.anchor,
            offsetSeconds: null,
            absoluteAt: reminder.absoluteAt,
            channels: JSON.stringify(reminder.channels),
            escalateAfterSeconds: reminder.escalateAfterSeconds,
            enabled: reminder.enabled,
        })),
        lists: Object.fromEntries(pkg.lists.map((list) => [list.id, {
            name: list.name,
            color: list.color,
            icon: list.icon,
            groupId: list.groupId,
            sortOrder: list.sortOrder,
            sortMode: list.sortMode,
        }])),
        tags: Object.fromEntries(pkg.tags.map((tag) => [tag.id, { name: tag.name, color: tag.color }])),
        tasks: Object.fromEntries(pkg.tasks.map((task) => [task.id, {
            listId: task.listId,
            title: task.title,
            notes: task.notes,
            status: task.status,
            importance: task.importance,
            dueAt: task.dueAt,
            dueTz: task.dueTz,
            scheduledStart: task.scheduledStart,
            scheduledEnd: task.scheduledEnd,
            myDayOn: task.myDayOn,
            rrule: task.rrule,
            rruleDtstart: task.rruleDtstart,
            tz: task.tz,
            nextOccurrenceAt: task.nextOccurrenceAt,
            sortOrder: task.sortOrder,
            completedAt: task.completedAt,
            assigneeType: task.assigneeType ?? null,
            assigneeId: task.assigneeId ?? null,
            tagIds: task.tags.map((tag) => tag.id),
        }])),
        steps: Object.fromEntries(pkg.tasks.flatMap((task) => task.steps.map((step) => [step.id, {
            taskId: task.id,
            title: step.title,
            done: step.done,
            sortOrder: step.sortOrder,
        }]))),
    }
}

function existingEmpty(): ExistingApplyState {
    return { lists: {}, tasks: {}, steps: {}, tags: {}, reminders: [] }
}

function parseFixture() {
    const result = convertedFixture()
    return {
        result,
        parsed: parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: result.importMap,
            remindersValue: result.reminders,
            warningsValue: result.warnings,
            account: 'fixture',
        }),
    }
}

describe('Microsoft To Do 导入预检与计划', () => {
    it('校验导入包、import-map、提醒与警告并统计跳过 / 警告', () => {
        const { result, parsed } = parseFixture()
        expect(parsed.packageValue.lists).toHaveLength(1)
        expect(parsed.importMap).toEqual(result.importMap)
        expect(parsed.reminders).toHaveLength(1)
        expect(parsed.warnings.some((warning) => warning.code === 'attachments_deferred')).toBe(true)
        expect(parsed.account).toBe('fixture')
    })

    it('拒绝损坏 / 来源不符 / 版本不匹配 / 与导入包不一致的 import-map', () => {
        const { result } = parseFixture()
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: { ...result.importMap, version: 2 },
            warningsValue: result.warnings,
        })).toThrow(/version=1|source=microsoft-todo/)
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: { ...result.importMap, source: 'other' },
            warningsValue: result.warnings,
        })).toThrow(/version=1|source=microsoft-todo/)
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: { ...result.importMap, lists: 'broken' },
            warningsValue: result.warnings,
        })).toThrow(/字符串映射/)
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: { ...result.importMap, account: 'other' },
            warningsValue: result.warnings,
            account: 'fixture',
        })).toThrow(/账号.*不一致/)
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: { ...result.importMap, lists: {} },
            warningsValue: result.warnings,
        })).toThrow(/不一致/)
    })

    it('拒绝非法导入包、重复 ID、断引用与非法提醒 / 警告', () => {
        const { result } = parseFixture()
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: { version: 1, app: 'x', exportedAt: 'x', lists: [], groups: [], tasks: [] },
            importMapValue: result.importMap,
        })).toThrow(/导入包校验失败/)

        const duplicate = structuredClone(result.package)
        duplicate.tasks.push(structuredClone(duplicate.tasks[0]!))
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: duplicate,
            importMapValue: result.importMap,
        })).toThrow(/任务 ID 重复/)

        const missingRef = structuredClone(result.package)
        missingRef.tasks[0]!.listId = 'missing-list'
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: missingRef,
            importMapValue: result.importMap,
        })).toThrow(/不存在的列表/)

        const withGroup = structuredClone(result.package)
        withGroup.groups = [{ id: 'group-1', name: '合成分组', sortOrder: 1024 }]
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: withGroup,
            importMapValue: result.importMap,
        })).toThrow(/尚未支持分组/)

        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: { ...result.importMap, tags: { a: result.package.tags[0]!.id, b: result.package.tags[0]!.id } },
        })).toThrow(/重复的本地 ID/)
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: { ...result.importMap, fingerprints: { ...result.importMap.fingerprints, [`list:list-1`]: '' } },
        })).toThrow(/缺少 列表 指纹映射/)
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: result.importMap,
            warningsValue: [{ code: 'x', severity: 'error', source: 's', message: 'm' }],
        })).toThrow(/warnings.json/)
        expect(() => parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: result.importMap,
            warningsValue: [{ code: 'reminder_invalid', severity: 'warning', source: 's', message: 'm' }],
        })).toThrow(/保留 code/)
    })

    it('非法 / 缺失提醒写 warning 跳过并按同任务同时间点去重', () => {
        const { result } = parseFixture()
        const reminder = result.reminders[0]!
        const invalid = [reminder, reminder]
        const parsedDuplicate = parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: result.importMap,
            remindersValue: invalid,
        })
        expect(parsedDuplicate.reminders).toHaveLength(1)
        expect(parsedDuplicate.warnings.filter((warning) => warning.code === 'reminder_duplicate')).toHaveLength(1)

        const parsedInvalid = parseMicrosoftTodoApplyInput({
            packageValue: result.package,
            importMapValue: result.importMap,
            remindersValue: [
                { ...reminder, anchor: 'due' },
                { ...reminder, channels: ['email'] },
                { ...reminder, escalateAfterSeconds: -1 },
                { ...reminder, absoluteAt: 'not-a-date' },
                { ...reminder, taskId: 'missing-task' },
                { ...reminder, sourceTaskId: '' },
                reminder,
            ],
        })
        expect(parsedInvalid.reminders).toHaveLength(1)
        expect(parsedInvalid.warnings.filter((warning) => warning.code === 'reminder_invalid')).toHaveLength(6)
        expect(parsedInvalid.warnings.some((warning) => warning.code === 'reminder_invalid'
            && warning.source === 'reminders[1]')).toBe(true)
        const plan = buildMicrosoftTodoApplyPlan(parsedInvalid.packageValue, existingEmpty(), parsedInvalid.reminders, parsedInvalid.warnings)
        expect(plan.reminders).toEqual({ create: 1, update: 0, unchanged: 0 })
        expect(plan.skip.reminders).toBe(6)
    })

    it('生成 create / update / unchanged 计划并保留 skip / warning 摘要', () => {
        const { result, parsed } = parseFixture()
        const createPlan = buildMicrosoftTodoApplyPlan(parsed.packageValue, existingEmpty(), parsed.reminders, parsed.warnings)
        expect(createPlan.lists).toEqual({ create: 1, update: 0, unchanged: 0 })
        expect(createPlan.tasks).toEqual({ create: 2, update: 0, unchanged: 0 })
        expect(createPlan.steps).toEqual({ create: 1, update: 0, unchanged: 0 })
        expect(createPlan.tags).toEqual({ create: 1, update: 0, unchanged: 0 })
        expect(createPlan.reminders).toEqual({ create: 1, update: 0, unchanged: 0 })
        expect(createPlan.skip).toEqual({ reminders: 0, attachments: 1 })
        expect(createPlan.warnings.warning).toBeGreaterThanOrEqual(1)
        expect(createPlan.warnings.total).toBe(parsed.warnings.length)

        const unchangedState = existingFromPackage(parsed.packageValue, parsed.reminders)
        const unchangedPlan = buildMicrosoftTodoApplyPlan(parsed.packageValue, unchangedState, parsed.reminders, parsed.warnings)
        expect(unchangedPlan.reminders).toEqual({ create: 0, update: 0, unchanged: 1 })
        expect(unchangedPlan.lists).toEqual({ create: 0, update: 0, unchanged: 1 })
        expect(unchangedPlan.tasks).toEqual({ create: 0, update: 0, unchanged: 2 })
        expect(unchangedPlan.steps).toEqual({ create: 0, update: 0, unchanged: 1 })
        expect(unchangedPlan.tags).toEqual({ create: 0, update: 0, unchanged: 1 })

        const changedState = structuredClone(unchangedState)
        changedState.lists[result.package.lists[0]!.id]!.name = '旧名称'
        changedState.tasks[result.package.tasks[0]!.id]!.title = '旧标题'
        changedState.steps[result.package.tasks[0]!.steps[0]!.id]!.title = '旧步骤'
        changedState.tags[result.package.tags[0]!.id]!.color = '#000000'
        const updatePlan = buildMicrosoftTodoApplyPlan(parsed.packageValue, changedState, parsed.reminders, parsed.warnings)
        expect(updatePlan.lists).toEqual({ create: 0, update: 1, unchanged: 0 })
        expect(updatePlan.tasks).toEqual({ create: 0, update: 1, unchanged: 1 })
        expect(updatePlan.steps).toEqual({ create: 0, update: 1, unchanged: 0 })
        expect(updatePlan.tags).toEqual({ create: 0, update: 1, unchanged: 0 })
        expect(updatePlan.reminders).toEqual({ create: 0, update: 0, unchanged: 1 })

        const lines = formatMicrosoftTodoApplyPlan(createPlan)
        const text = lines.join('\n')
        expect(text).toContain('清单：create 1 / update 0 / unchanged 0')
        expect(text).toContain('任务：create 2 / update 0 / unchanged 0')
        expect(text).toContain('提醒：create 1 / update 0 / unchanged 0')
        expect(text).toContain('跳过：无效提醒 0 / 附件引用 1')
        expect(text).toContain('警告：共')
        expect(text).not.toContain('合成任务')
        expect(text).not.toContain('合成备注')
    })

    it('步骤归属冲突时 fail-closed 拒绝', () => {
        const { result, parsed } = parseFixture()
        const state = existingFromPackage(parsed.packageValue)
        const step = result.package.tasks[0]!.steps[0]!
        state.steps[step.id]!.taskId = result.package.tasks[1]!.id
        expect(() => buildMicrosoftTodoApplyPlan(parsed.packageValue, state, parsed.reminders, parsed.warnings))
            .toThrow(/归属与导入包不一致/)
    })
})
