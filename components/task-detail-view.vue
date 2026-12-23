<template>
    <aside class="task-detail" :aria-label="t('tasks.detail')">
        <div v-if="!standalone" class="task-detail__head">
            <h2 class="task-detail__head-title">
                {{ task?.title || t('tasks.detail') }}
            </h2>
            <button
                v-if="!standalone"
                type="button"
                class="task-detail__icon-button"
                :aria-label="t('tasks.closeAria')"
                @click="emit('close')"
            >
                <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    aria-hidden="true"
                >
                    <path
                        d="M6 6l12 12M18 6 6 18"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                    />
                </svg>
            </button>
        </div>

        <p v-if="loading && !task" class="task-detail__state">
            {{ t('tasks.loading') }}
        </p>
        <div
            v-else-if="error"
            class="task-detail__state"
            role="alert"
        >
            <p>{{ error }}</p>
            <CaomeiButton
                size="sm"
                variant="secondary"
                @click="load"
            >
                {{ t('tasks.retry') }}
            </CaomeiButton>
        </div>

        <template v-else-if="task">
            <p
                v-if="isReadonly"
                class="task-detail__readonly"
                role="status"
            >
                {{ t('tasks.readonlyNotice') }}
            </p>
            <div class="task-detail__title-row">
                <span
                    v-if="isReadonly"
                    class="task-detail__check task-detail__check--static"
                    :class="{'task-detail__check--done': task.status === 'done'}"
                    role="img"
                    :aria-label="task.status === 'done' ? t('tasks.statusDone') : t('tasks.statusTodo')"
                >
                    <svg
                        v-if="task.status === 'done'"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                    >
                        <path
                            d="M5 12.5 10 17l9-10"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                    </svg>
                </span>
                <button
                    v-else
                    type="button"
                    class="task-detail__check"
                    :class="{'task-detail__check--done': task.status === 'done'}"
                    :aria-label="task.status === 'done' ? t('tasks.markIncomplete') : t('tasks.complete')"
                    :aria-pressed="task.status === 'done'"
                    @click="toggleDone"
                >
                    <svg
                        v-if="task.status === 'done'"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        aria-hidden="true"
                    >
                        <path
                            d="M5 12.5 10 17l9-10"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                    </svg>
                </button>

                <span v-if="isReadonly" class="task-detail__title-text">
                    {{ task.title }}
                </span>
                <input
                    v-else
                    v-model="titleDraft"
                    class="task-detail__title-input"
                    type="text"
                    maxlength="500"
                    :aria-label="t('tasks.titleAria')"
                    @blur="saveTitle"
                    @keydown.enter.prevent="saveTitle"
                >

                <button
                    v-if="!isReadonly"
                    type="button"
                    class="task-detail__star"
                    :class="{'task-detail__star--active': task.importance > 0}"
                    :aria-label="task.importance > 0 ? t('tasks.unstar') : t('tasks.star')"
                    :aria-pressed="task.importance > 0"
                    @click="toggleStar"
                >
                    <svg
                        viewBox="0 0 24 24"
                        width="20"
                        height="20"
                        aria-hidden="true"
                    >
                        <path
                            d="m12 3.5 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5Z"
                            :fill="task.importance > 0 ? 'currentColor' : 'none'"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linejoin="round"
                        />
                    </svg>
                </button>
            </div>

            <div class="task-detail__due">
                <span class="task-detail__due-label">{{ t('tasks.due') }}</span>
                <CaomeiDatePicker
                    v-model="dueDate"
                    class="task-detail__due-picker"
                    selection-mode="single"
                    :readonly="isReadonly"
                    :placeholder="t('tasks.duePlaceholder')"
                    :aria-label="t('tasks.dueAria')"
                />
                <div class="task-detail__due-side">
                    <span v-if="dueHint" class="task-detail__due-hint">{{ dueHint }}</span>
                    <div v-if="!isReadonly" class="task-detail__due-actions">
                        <button
                            type="button"
                            class="link-action"
                            @click="setDueToday"
                        >
                            {{ t('dates.today') }}
                        </button>
                        <button
                            type="button"
                            class="link-action"
                            @click="setDueTomorrow"
                        >
                            {{ t('dates.tomorrow') }}
                        </button>
                        <button
                            v-if="task.dueAt"
                            type="button"
                            class="link-action link-action--muted"
                            @click="clearDue"
                        >
                            {{ t('tasks.clearDueShort') }}
                        </button>
                    </div>
                </div>
            </div>

            <div class="task-detail__start">
                <span class="task-detail__due-label">{{ t('tasks.scheduledStart') }}</span>
                <CaomeiDatePicker
                    v-model="startDate"
                    class="task-detail__start-picker"
                    selection-mode="single"
                    show-time
                    hour-format="24"
                    :readonly="isReadonly"
                    :placeholder="t('tasks.startPlaceholder')"
                    :aria-label="t('tasks.startAria')"
                />
                <div class="task-detail__due-side">
                    <div v-if="!isReadonly && task.scheduledStart" class="task-detail__due-actions">
                        <button
                            type="button"
                            class="link-action link-action--muted"
                            @click="clearStart"
                        >
                            {{ t('tasks.clearDueShort') }}
                        </button>
                    </div>
                </div>
            </div>

            <div
                v-if="!isReadonly"
                class="task-detail__quick"
                role="group"
                :aria-label="t('tasks.quickActions')"
            >
                <div class="task-detail__quick-actions">
                    <button
                        type="button"
                        class="quick-action"
                        :class="{'quick-action--on': Boolean(task.myDayOn)}"
                        :aria-pressed="Boolean(task.myDayOn)"
                        @click="toggleMyDay"
                    >
                        <span aria-hidden="true">☀</span>
                        {{ task.myDayOn ? t('tasks.removeMyDay') : t('tasks.addMyDay') }}
                    </button>
                    <button
                        v-if="task.rrule"
                        type="button"
                        class="quick-action"
                        @click="skipCurrent"
                    >
                        {{ t('tasks.skipOccurrence') }}
                    </button>
                </div>
                <label class="quick-repeat">
                    <span class="quick-repeat__label">{{ t('tasks.repeat') }}</span>
                    <CaomeiSelect
                        :model-value="repeatValue"
                        :options="repeatOptions"
                        @update:model-value="changeRepeat"
                    />
                </label>
            </div>

            <p
                v-if="actionError || repeatError"
                class="task-detail__action-error"
                role="alert"
            >
                {{ actionError || repeatError }}
            </p>

            <section class="task-detail__section">
                <h3>{{ t('tasks.steps') }} <span>{{ stepProgress }}</span></h3>
                <ul v-if="task.steps.length" class="step-list">
                    <li
                        v-for="step in task.steps"
                        :key="step.id"
                        class="step-item"
                    >
                        <span
                            v-if="isReadonly"
                            class="step-item__check step-item__check--static"
                            :class="{'step-item__check--done': step.done}"
                            role="img"
                            :aria-label="step.done ? t('tasks.statusDone') : t('tasks.statusTodo')"
                        >
                            <svg
                                v-if="step.done"
                                viewBox="0 0 24 24"
                                width="12"
                                height="12"
                            >
                                <path
                                    d="M5 12.5 10 17l9-10"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2.5"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                />
                            </svg>
                        </span>
                        <button
                            v-else
                            type="button"
                            class="step-item__check"
                            :class="{'step-item__check--done': step.done}"
                            :aria-label="step.done ? t('tasks.markStepUndone') : t('tasks.completeStep')"
                            :aria-pressed="step.done"
                            @click="toggleStep(step.id, !step.done)"
                        >
                            <svg
                                v-if="step.done"
                                viewBox="0 0 24 24"
                                width="12"
                                height="12"
                                aria-hidden="true"
                            >
                                <path
                                    d="M5 12.5 10 17l9-10"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2.5"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                />
                            </svg>
                        </button>
                        <span
                            v-if="isReadonly"
                            class="step-item__title"
                            :class="{'step-item__title--done': step.done}"
                        >
                            {{ step.title }}
                        </span>
                        <input
                            v-else
                            class="step-item__title"
                            :class="{'step-item__title--done': step.done}"
                            :value="step.title"
                            maxlength="500"
                            :aria-label="t('tasks.stepContent')"
                            @change="renameStep(step.id, $event)"
                        >
                        <button
                            v-if="!isReadonly"
                            type="button"
                            class="step-item__delete"
                            :aria-label="t('tasks.deleteStep')"
                            @click="removeTaskStep(step.id)"
                        >
                            ×
                        </button>
                    </li>
                </ul>
                <form
                    v-if="!isReadonly"
                    class="step-add"
                    @submit.prevent="submitStep"
                >
                    <input
                        v-model="stepDraft"
                        class="step-add__input"
                        type="text"
                        maxlength="500"
                        :placeholder="t('tasks.addStepPlaceholder')"
                        :aria-label="t('tasks.newStep')"
                        :disabled="addingStep"
                    >
                    <CaomeiButton
                        type="submit"
                        size="sm"
                        variant="ghost"
                        :disabled="!stepDraft.trim()"
                        :loading="addingStep"
                    >
                        {{ t('tasks.add') }}
                    </CaomeiButton>
                </form>
            </section>

            <section class="task-detail__section">
                <h3>{{ t('tasks.tags') }}</h3>
                <div class="tag-list">
                    <span
                        v-for="tag in task.tags"
                        :key="tag.id"
                        class="tag-chip"
                    >
                        <span
                            class="tag-chip__dot"
                            :style="{background: tag.color || 'var(--caomei-color-text-muted)'}"
                            aria-hidden="true"
                        />
                        {{ tag.name }}
                        <button
                            v-if="!isReadonly"
                            type="button"
                            class="tag-chip__remove"
                            :aria-label="t('tasks.removeTag', {name: tag.name})"
                            @click="removeTag(tag.id)"
                        >
                            ×
                        </button>
                    </span>
                    <span v-if="!task.tags.length" class="tag-list__empty">{{ t('tasks.noTags') }}</span>
                </div>
                <form
                    v-if="!isReadonly"
                    class="tag-add"
                    @submit.prevent="submitTag"
                >
                    <input
                        v-model="tagDraft"
                        class="tag-add__input"
                        type="text"
                        maxlength="40"
                        :placeholder="t('tasks.addTagPlaceholder')"
                        :aria-label="t('tasks.newTag')"
                        :disabled="tagSaving"
                    >
                    <CaomeiButton
                        type="submit"
                        size="sm"
                        variant="ghost"
                        :disabled="!tagDraft.trim()"
                        :loading="tagSaving"
                    >
                        {{ t('tasks.add') }}
                    </CaomeiButton>
                </form>
                <p
                    v-if="tagError"
                    class="task-detail__action-error"
                    role="alert"
                >
                    {{ tagError }}
                </p>
            </section>

            <label v-if="!isReadonly" class="task-detail__field">
                <span>{{ t('tasks.assignTo') }}</span>
                <CaomeiSelect
                    class="task-detail__assignee"
                    :model-value="task.assigneeType === 'user' ? (task.assigneeId ?? '') : ''"
                    :options="assigneeOptions"
                    :disabled="assigneeSaving"
                    @update:model-value="changeAssignee"
                />
            </label>
            <p
                v-if="assigneeError"
                class="task-detail__action-error"
                role="alert"
            >
                {{ assigneeError }}
            </p>

            <label class="task-detail__field">
                <span>{{ t('tasks.notes') }}</span>
                <textarea
                    v-if="!isReadonly"
                    v-model="notesDraft"
                    class="task-detail__notes"
                    rows="4"
                    maxlength="20000"
                    :placeholder="t('tasks.notesPlaceholder')"
                    @blur="saveNotes"
                />
                <span v-else class="task-detail__notes task-detail__notes--readonly">
                    {{ task.notes || t('tasks.noNotes') }}
                </span>
            </label>

            <ReminderCard
                :task-id="taskId"
                :readonly="isReadonly"
                :has-due="Boolean(task.dueAt)"
                :has-scheduled="Boolean(task.scheduledStart)"
            />

            <TaskAttachments :task-id="taskId" :readonly="isReadonly" />

            <section class="task-detail__section">
                <h3>{{ t('tasks.plan') }}</h3>
                <dl class="task-detail__meta">
                    <div>
                        <dt>{{ t('tasks.due') }}</dt>
                        <dd>{{ task.dueAt ? t('tasks.dueValue', {label: dueLabel(task.dueAt), time: dateTime(task.dueAt)}) : t('dates.notSet') }}</dd>
                    </div>
                    <div>
                        <dt>{{ t('tasks.myDay') }}</dt>
                        <dd>{{ task.myDayOn ?? t('tasks.notAdded') }}</dd>
                    </div>
                    <div v-if="task.rrule">
                        <dt>{{ t('tasks.repeat') }}</dt>
                        <dd>{{ repeatLabel }}</dd>
                    </div>
                    <div v-if="task.nextOccurrenceAt">
                        <dt>{{ t('tasks.next') }}</dt>
                        <dd>{{ dateTime(task.nextOccurrenceAt) }}</dd>
                    </div>
                    <div>
                        <dt>{{ t('tasks.created') }}</dt>
                        <dd>{{ dateTime(task.createdAt) }}</dd>
                    </div>
                </dl>
            </section>

            <div v-if="!isReadonly" class="task-detail__footer">
                <CaomeiButton
                    variant="ghost"
                    tone="danger"
                    @click="requestDelete"
                >
                    {{ t('tasks.deleteTask') }}
                </CaomeiButton>
            </div>
        </template>

        <!-- 任务详情抽屉内的弹窗；层级由 caomei-ui 默认浮层栈按打开顺序自动分配 -->
        <CaomeiDialog
            v-if="!isReadonly"
            :open="customRepeatOpen"
            :title="t('tasks.customRepeat')"
            size="sm"
            @update:open="customRepeatOpen = $event"
        >
            <label class="task-detail__field">
                <span>RRULE</span>
                <CaomeiInput
                    v-model="customRule"
                    :placeholder="t('tasks.repeatRulePlaceholder')"
                />
            </label>
            <p
                v-if="repeatError"
                class="task-detail__action-error"
                role="alert"
            >
                {{ repeatError }}
            </p>
            <template #footer>
                <div class="task-detail__dialog-actions">
                    <CaomeiButton variant="ghost" @click="customRepeatOpen = false">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        variant="primary"
                        :loading="repeatSaving"
                        @click="saveCustomRepeat"
                    >
                        {{ t('common.save') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>

        <CaomeiDialog
            v-if="!isReadonly"
            :open="deleteOpen"
            :title="t('tasks.deleteTask')"
            size="sm"
            @update:open="deleteOpen = $event"
        >
            <p class="task-detail__state">
                {{ t('tasks.deleteConfirm') }}
            </p>
            <p
                v-if="deleteError"
                class="task-detail__action-error"
                role="alert"
            >
                {{ deleteError }}
            </p>
            <template #footer>
                <div class="task-detail__dialog-actions">
                    <CaomeiButton variant="ghost" @click="deleteOpen = false">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        tone="danger"
                        :loading="deleting"
                        @click="confirmDelete"
                    >
                        {{ t('tasks.delete') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>
    </aside>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
const { dueLabel, dateTime, timeOfDay } = useAppDate()
import type { TaskDto } from '~~/shared/types/tasks'
import type { ListMemberDto } from '~~/shared/types/lists'
import {
    addDaysKey,
    currentTimeZone,
    localDateKey,
    localDayStartIso,
} from '~~/shared/utils/dates'
import { resolveScheduledEnd } from '~/lib/task-schedule'

const props = defineProps<{
    taskId: string
    standalone?: boolean
    /** 宿主已知查看者角色时的即时只读标记；详情加载后以 task.role 为准。 */
    readonly?: boolean
}>()

const emit = defineEmits<{
    close: []
    updated: [task: TaskDto]
    deleted: []
}>()

const { task, loading, error, load, update, addStep, updateStep, removeStep, skip, setTags, remove } = useTaskDetail(() => props.taskId)
const { tags: allTags, refresh: refreshTags, create: createTag } = useTags()
const { settings: userSettings, refresh: refreshPreferences } = useUserPreferences()
const isReadonly = computed(() => props.readonly === true || task.value?.role === 'viewer')
const { play: playCompletionSound } = useCompletionSound()

// 独立详情路由可能直接深链进入，这里兜底拉取偏好（重复调用会按 ready 幂等跳过）。
void refreshPreferences()

const titleDraft = ref('')
const notesDraft = ref('')
const stepDraft = ref('')
const addingStep = ref(false)
const tagDraft = ref('')
const tagSaving = ref(false)
const tagError = ref('')
const actionError = ref('')
const deleteOpen = ref(false)
const deleteError = ref('')
const deleting = ref(false)
const customRepeatOpen = ref(false)
const customRule = ref('')
const repeatError = ref('')
const repeatSaving = ref(false)
const members = ref<ListMemberDto[]>([])
const assigneeSaving = ref(false)
const assigneeError = ref('')

const assigneeOptions = computed(() => [
    { label: t('tasks.unassigned'), value: '' },
    ...members.value.map((member) => ({
        label: member.name || member.email || member.userId,
        value: member.userId,
    })),
])

watch(() => task.value?.listId, async (listId) => {
    if (!listId) {
        members.value = []
        return
    }
    try {
        members.value = await $fetch<ListMemberDto[]>(`/api/lists/${listId}/members`)
    } catch {
        members.value = []
    }
}, { immediate: true })

async function changeAssignee(value: string | number | null | undefined): Promise<void> {
    if (!task.value || assigneeSaving.value) {
        return
    }
    const assigneeId = typeof value === 'string' && value ? value : null
    assigneeSaving.value = true
    assigneeError.value = ''
    try {
        const updated = await $fetch<TaskDto>(`/api/tasks/${task.value.id}/assignee`, {
            method: 'PUT',
            body: { userId: assigneeId },
        })
        reportTask(updated)
        await load()
    } catch (reason) {
        assigneeError.value = !import.meta.client || navigator.onLine
            ? apiErrorMessage(reason, t('tasks.assignFailed'))
            : t('tasks.offlineAssign')
    } finally {
        assigneeSaving.value = false
    }
}

const repeatOptions = computed(() => [
    { label: t('tasks.repeatNone'), value: 'none' },
    { label: t('tasks.repeatDaily'), value: 'FREQ=DAILY' },
    { label: t('tasks.repeatWeekdays'), value: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' },
    { label: t('tasks.repeatWeekly'), value: 'FREQ=WEEKLY' },
    { label: t('tasks.repeatMonthly'), value: 'FREQ=MONTHLY' },
    { label: t('tasks.repeatYearly'), value: 'FREQ=YEARLY' },
    { label: t('tasks.repeatCustom'), value: 'custom' },
])

const repeatValue = computed(() => {
    const rule = task.value?.rrule
    if (!rule) {
        return 'none'
    }
    return repeatOptions.value.some((option) => option.value === rule && option.value !== 'custom')
        ? rule
        : 'custom'
})

const repeatLabel = computed(() => {
    const option = repeatOptions.value.find((item) => item.value === task.value?.rrule)
    return option && option.value !== 'custom' ? option.label : (task.value?.rrule ?? '')
})

const stepProgress = computed(() => {
    if (!task.value) {
        return ''
    }
    const done = task.value.steps.filter((step) => step.done).length
    return `${done}/${task.value.steps.length}`
})

watch(task, (value) => {
    titleDraft.value = value?.title ?? ''
    notesDraft.value = value?.notes ?? ''
}, { immediate: true })

onMounted(() => {
    void load()
    void refreshTags()
})
watch(() => props.taskId, load)

function reportTask(updated: TaskDto): void {
    emit('updated', updated)
}

async function saveTitle(): Promise<void> {
    if (!task.value) {
        return
    }
    const value = titleDraft.value.trim()
    if (!value || value === task.value.title) {
        titleDraft.value = task.value.title
        return
    }
    try {
        reportTask(await update({ title: value }))
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
        titleDraft.value = task.value.title
    }
}

async function saveNotes(): Promise<void> {
    if (!task.value) {
        return
    }
    const value = notesDraft.value
    if (value === (task.value.notes ?? '')) {
        return
    }
    try {
        reportTask(await update({ notes: value || null }))
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

async function runAction(action: () => Promise<TaskDto>): Promise<void> {
    actionError.value = ''
    try {
        reportTask(await action())
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

async function toggleDone(): Promise<void> {
    if (!task.value) {
        return
    }
    const completing = task.value.status !== 'done'
    await runAction(() => update({ status: task.value?.status === 'done' ? 'todo' : 'done' }))
    if (completing && !actionError.value) {
        playCompletionSound()
    }
}

async function toggleStar(): Promise<void> {
    if (!task.value) {
        return
    }
    await runAction(() => update({ importance: task.value?.importance ? 0 : 1 }))
}

const todayKey = computed(() => localDateKey())
const tomorrowKey = computed(() => addDaysKey(todayKey.value, 1))

// 到期用日期选择器直接设置绝对日期；相对说法（今天 / 明天）只作为提示。
const dueDate = computed<Date | null>({
    get: () => (task.value?.dueAt ? new Date(task.value.dueAt) : null),
    set: (value) => {
        if (!value) {
            void clearDue()
            return
        }
        void setDue(localDateKey(value))
    },
})

// 开始时间是「时间块」入口：日历与「开始时间」提醒锚点都依赖它。
const startDate = computed<Date | null>({
    get: () => (task.value?.scheduledStart ? new Date(task.value.scheduledStart) : null),
    set: (value) => {
        if (!value) {
            void clearStart()
            return
        }
        const startIso = value.toISOString()
        void runAction(() => update({
            scheduledStart: startIso,
            scheduledEnd: resolveScheduledEnd(startIso, task.value?.scheduledEnd),
        }))
    },
})

async function clearStart(): Promise<void> {
    await runAction(() => update({ scheduledStart: null, scheduledEnd: null }))
}

const dueHint = computed(() => {
    const dueAt = task.value?.dueAt
    if (!dueAt) {
        return ''
    }
    const label = dueLabel(dueAt)
    const relative = [t('dates.today'), t('dates.tomorrow'), t('dates.yesterday')]
    return [relative.includes(label) ? label : '', timeOfDay(dueAt)].filter(Boolean).join(' ')
})

async function toggleMyDay(): Promise<void> {
    if (!task.value) {
        return
    }
    const next = task.value.myDayOn === todayKey.value ? null : todayKey.value
    await runAction(() => update({ myDayOn: next }))
}

async function setDueToday(): Promise<void> {
    await setDue(todayKey.value)
}

async function setDueTomorrow(): Promise<void> {
    await setDue(tomorrowKey.value)
}

async function setDue(key: string): Promise<void> {
    await runAction(() => update({
        dueAt: localDayStartIso(key),
        dueTz: currentTimeZone(),
    }))
}

async function clearDue(): Promise<void> {
    await runAction(() => update({ dueAt: null, dueTz: null }))
}

async function submitStep(): Promise<void> {
    const value = stepDraft.value.trim()
    if (!value || addingStep.value) {
        return
    }
    addingStep.value = true
    actionError.value = ''
    try {
        await addStep(value)
        stepDraft.value = ''
        emitTaskSnapshot()
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    } finally {
        addingStep.value = false
    }
}

async function submitTag(): Promise<void> {
    const name = tagDraft.value.trim()
    if (!name || tagSaving.value || !task.value) {
        return
    }
    tagSaving.value = true
    tagError.value = ''
    try {
        let tag = allTags.value.find((item) => item.name.toLowerCase() === name.toLowerCase())
        tag ??= await createTag({ name })
        if (!task.value.tags.some((item) => item.id === tag.id)) {
            await setTags([...task.value.tags.map((item) => item.id), tag.id])
            emitTaskSnapshot()
        }
        tagDraft.value = ''
    } catch (cause) {
        tagError.value = apiErrorMessage(cause)
    } finally {
        tagSaving.value = false
    }
}

async function removeTag(tagId: string): Promise<void> {
    if (!task.value) {
        return
    }
    tagError.value = ''
    try {
        await setTags(task.value.tags.filter((tag) => tag.id !== tagId).map((tag) => tag.id))
        emitTaskSnapshot()
    } catch (cause) {
        tagError.value = apiErrorMessage(cause)
    }
}

function emitTaskSnapshot(): void {
    if (task.value) {
        emit('updated', task.value)
    }
}

async function changeRepeat(value: string | number | null | undefined): Promise<void> {
    if (!task.value || typeof value !== 'string' || value === repeatValue.value) {
        return
    }
    if (value === 'custom') {
        customRule.value = task.value.rrule ?? 'FREQ=WEEKLY'
        repeatError.value = ''
        customRepeatOpen.value = true
        return
    }
    repeatError.value = ''
    try {
        const rule = value === 'none' ? null : value
        reportTask(await update({
            rrule: rule,
            rruleDtstart: rule ? (task.value.rruleDtstart ?? task.value.dueAt ?? new Date().toISOString()) : undefined,
            tz: rule ? (task.value.tz ?? currentTimeZone()) : undefined,
        }))
    } catch (cause) {
        repeatError.value = apiErrorMessage(cause)
    }
}

async function saveCustomRepeat(): Promise<void> {
    if (!task.value || repeatSaving.value) {
        return
    }
    const rule = customRule.value.trim()
    if (!rule) {
        repeatError.value = t('tasks.rruleEmpty')
        return
    }
    repeatSaving.value = true
    repeatError.value = ''
    try {
        reportTask(await update({
            rrule: rule,
            rruleDtstart: task.value.rruleDtstart ?? task.value.dueAt ?? new Date().toISOString(),
            tz: task.value.tz ?? currentTimeZone(),
        }))
        customRepeatOpen.value = false
    } catch (cause) {
        repeatError.value = apiErrorMessage(cause)
    } finally {
        repeatSaving.value = false
    }
}

async function skipCurrent(): Promise<void> {
    repeatError.value = ''
    try {
        reportTask(await skip())
    } catch (cause) {
        repeatError.value = apiErrorMessage(cause)
    }
}

async function toggleStep(stepId: string, done: boolean): Promise<void> {
    actionError.value = ''
    try {
        await updateStep(stepId, { done })
        emitTaskSnapshot()
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

async function renameStep(stepId: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const value = input.value.trim()
    const existing = task.value?.steps.find((step) => step.id === stepId)
    if (!existing) {
        return
    }
    if (!value) {
        input.value = existing.title
        return
    }
    if (value === existing.title) {
        return
    }
    actionError.value = ''
    try {
        await updateStep(stepId, { title: value })
        emitTaskSnapshot()
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
        input.value = existing.title
    }
}

async function removeTaskStep(stepId: string): Promise<void> {
    actionError.value = ''
    try {
        await removeStep(stepId)
        emitTaskSnapshot()
    } catch (cause) {
        actionError.value = apiErrorMessage(cause)
    }
}

function requestDelete(): void {
    if (userSettings.value.confirmDelete) {
        deleteOpen.value = true
        return
    }
    void confirmDelete()
}

async function confirmDelete(): Promise<void> {
    if (deleting.value) {
        return
    }
    deleting.value = true
    deleteError.value = ''
    try {
        await remove()
        deleteOpen.value = false
        emit('deleted')
    } catch (cause) {
        deleteError.value = apiErrorMessage(cause)
        // 直删路径没有对话框承载错误，回退到页面级提示，避免静默失败；确认路径不重复播报。
        if (!deleteOpen.value) {
            actionError.value = deleteError.value
        }
    } finally {
        deleting.value = false
    }
}

</script>

<style scoped lang="scss">
.task-detail {
    display: flex;
    container-name: task-detail;
    flex-direction: column;
    gap: 20px;
    padding: 20px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
    container-type: inline-size;
}

.task-detail__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.task-detail__head-title {
    overflow: hidden;
    margin: 0;
    font-size: 16px;
    line-height: 1.5;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.task-detail__icon-button {
    display: inline-flex;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    margin: -10px -10px -10px 0;
    padding: 0;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
}

.task-detail__icon-button:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
}

.task-detail__state {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.task-detail__title-row {
    display: flex;
    align-items: center;
    gap: 4px;
}

.task-detail__check {
    display: inline-flex;
    width: 40px;
    height: 44px;
    flex: 0 0 40px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    position: relative;
    color: var(--caomei-color-bg);
    cursor: pointer;
}

.task-detail__check::before {
    width: 22px;
    height: 22px;
    border: 2px solid var(--caomei-color-control-border);
    border-radius: 50%;
    content: '';
}

.task-detail__check--done::before {
    border-color: var(--caomei-color-primary);
    background: var(--caomei-color-primary);
}

.task-detail__check:hover::before {
    border-color: var(--caomei-color-primary);
}

.task-detail__check svg {
    position: absolute;
}

.task-detail__title-input {
    min-width: 0;
    min-height: 44px;
    flex: 1;
    padding: 4px 8px;
    border: 1px solid transparent;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 18px;
    font-weight: 600;
}

.task-detail__title-text {
    min-width: 0;
    min-height: 44px;
    flex: 1;
    padding: 4px 8px;
    color: var(--caomei-color-text);
    font-size: 18px;
    font-weight: 600;
    line-height: 1.4;
    overflow-wrap: anywhere;
}

.task-detail__check--static,
.step-item__check--static {
    cursor: default;
    pointer-events: none;
}

.task-detail__readonly {
    margin: 0;
    padding: 8px 12px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.task-detail__notes.task-detail__notes--readonly {
    display: block;
    min-height: 44px;
    background: var(--caomei-color-bg-elevated);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.task-detail__title-input:focus {
    border-color: var(--caomei-color-control-border);
    background: var(--caomei-color-bg);
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.task-detail__star {
    display: inline-flex;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
}

.task-detail__star:hover,
.task-detail__star--active {
    color: #d97706;
}

.task-detail__quick {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
}

.task-detail__quick-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.task-detail__due,
.task-detail__start {
    display: grid;
    grid-template-columns: 64px 240px minmax(0, 1fr);
    align-items: center;
    gap: 8px 12px;
    padding: 0 0 4px;
}

.task-detail__due-label {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    white-space: nowrap;
}

.task-detail__due :deep(.task-detail__due-picker),
.task-detail__start :deep(.task-detail__start-picker) {
    // 组件默认按 12rem / 15rem 限宽，这里让两个字段对齐到同一列宽。
    width: 100%;
    min-width: 0;
    max-width: none;
}

.task-detail__due-side {
    display: flex;
    min-width: 0;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 4px 8px;
}

.task-detail__due-hint {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.task-detail__due-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
}

@container task-detail (max-width: 520px) {
    .task-detail__due,
    .task-detail__start {
        grid-template-columns: minmax(0, 1fr);
        gap: 4px;
    }

    .task-detail__due-side {
        justify-content: flex-start;
    }
}

.link-action {
    display: inline-flex;
    min-height: 36px;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--caomei-radius-sm);
    background: none;
    color: var(--caomei-color-primary);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
    white-space: nowrap;
}

.link-action:hover {
    background: var(--caomei-color-bg-elevated);
}

.link-action--muted {
    color: var(--caomei-color-text-muted);
}

.quick-action {
    display: inline-flex;
    min-height: 36px;
    max-width: 100%;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid transparent;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
    white-space: nowrap;
}

.quick-action:hover {
    color: var(--caomei-color-text);
}

.quick-action--on {
    border-color: var(--caomei-color-primary);
    color: var(--caomei-color-primary);
}

.quick-repeat {
    --caomei-select-max-width: none;

    display: grid;
    width: 100%;
    min-width: 0;
    grid-template-columns: 64px minmax(0, 240px);
    align-items: center;
    gap: 8px 12px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.quick-repeat__label {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    white-space: nowrap;
}

@container task-detail (max-width: 520px) {
    .quick-repeat {
        grid-template-columns: minmax(0, 1fr);
        gap: 4px;
    }
}

@media (width <= 767px) {
    .task-detail__due-actions .link-action {
        min-width: 44px;
        min-height: 44px;
    }

    .quick-action {
        min-height: 44px;
    }
}

.task-detail__action-error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.task-detail__section {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.task-detail__section h3 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0;
    font-size: 14px;
    font-weight: 600;
}

.task-detail__section h3 span {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    font-weight: 400;
}

.step-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.step-item {
    display: flex;
    align-items: center;
    gap: 4px;
}

.step-item__check {
    display: inline-flex;
    width: 36px;
    height: 40px;
    flex: 0 0 36px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    position: relative;
    color: var(--caomei-color-bg);
    cursor: pointer;
}

.step-item__check::before {
    width: 18px;
    height: 18px;
    border: 2px solid var(--caomei-color-control-border);
    border-radius: 4px;
    content: '';
}

.step-item__check--done::before {
    border-color: var(--caomei-color-primary);
    background: var(--caomei-color-primary);
}

.step-item__check svg {
    position: absolute;
}

.step-item__title {
    min-width: 0;
    min-height: 40px;
    flex: 1;
    padding: 2px 6px;
    border: 1px solid transparent;
    border-radius: var(--caomei-radius-sm);
    background: transparent;
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 14px;
}

.step-item__title:focus {
    border-color: var(--caomei-color-control-border);
    background: var(--caomei-color-bg);
    outline: none;
}

.step-item__title--done {
    color: var(--caomei-color-text-muted);
    text-decoration: line-through;
}

.step-item__delete {
    display: inline-flex;
    width: 36px;
    height: 40px;
    flex: 0 0 36px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 18px;
}

.step-item__delete:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
}

.step-add,
.tag-add {
    display: flex;
    align-items: center;
    gap: 8px;
}

.step-add__input,
.tag-add__input {
    min-width: 0;
    min-height: 40px;
    flex: 1;
    padding: 0 12px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 14px;
    transition: border-color 150ms ease;
}

.step-add__input::placeholder,
.tag-add__input::placeholder {
    color: var(--caomei-color-text-muted);
    opacity: 1;
}

.step-add__input:hover:not(:disabled),
.tag-add__input:hover:not(:disabled) {
    border-color: var(--caomei-color-primary);
}

.step-add__input:focus,
.tag-add__input:focus {
    border-color: var(--caomei-color-primary);
    background: var(--caomei-color-bg);
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.step-add__input:disabled,
.tag-add__input:disabled {
    border-color: var(--caomei-color-control-border);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text-muted);
    cursor: not-allowed;
    opacity: 0.7;
}

.tag-list {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
}

.tag-chip {
    display: inline-flex;
    min-height: 32px;
    align-items: center;
    gap: 6px;
    padding: 2px 4px 2px 10px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: 999px;
    background: var(--caomei-color-bg);
    font-size: 13px;
}

.tag-chip__dot {
    width: 8px;
    height: 8px;
    flex: 0 0 8px;
    border-radius: 50%;
}

.tag-chip__remove {
    display: inline-flex;
    width: 28px;
    height: 28px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 16px;
}

.tag-chip__remove:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
}

.tag-list__empty {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.task-detail__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 600;
}

.task-detail__field :deep(.caomei-select__field) {
    width: 100%;
    max-width: none;
}

.task-detail__notes {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 14px;
    font-weight: 400;
    line-height: 1.5;
    resize: vertical;
}

.task-detail__notes:focus {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.task-detail__meta {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    font-size: 14px;
}

.task-detail__meta div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
}

.task-detail__meta dt {
    color: var(--caomei-color-text-muted);
}

.task-detail__meta dd {
    margin: 0;
    text-align: right;
}

.task-detail__footer {
    display: flex;
    justify-content: flex-end;
}

.task-detail__dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}

@media (width <= 767px) {
    .task-detail {
        padding: 12px;
        border: 0;
        border-radius: 0;
    }

    .step-add__input,
    .tag-add__input {
        min-height: 44px;
    }
}
</style>
