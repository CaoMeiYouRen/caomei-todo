<template>
    <aside class="task-detail" aria-label="任务详情">
        <div v-if="!standalone" class="task-detail__head">
            <h2 class="task-detail__head-title">
                {{ task?.title || '任务详情' }}
            </h2>
            <button
                v-if="!standalone"
                type="button"
                class="task-detail__icon-button"
                aria-label="关闭详情"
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
            正在加载任务…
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
                重试
            </CaomeiButton>
        </div>

        <template v-else-if="task">
            <div class="task-detail__title-row">
                <button
                    type="button"
                    class="task-detail__check"
                    :class="{'task-detail__check--done': task.status === 'done'}"
                    :aria-label="task.status === 'done' ? '标记为未完成' : '完成任务'"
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

                <input
                    v-model="titleDraft"
                    class="task-detail__title-input"
                    type="text"
                    maxlength="500"
                    aria-label="任务标题"
                    @blur="saveTitle"
                    @keydown.enter.prevent="saveTitle"
                >

                <button
                    type="button"
                    class="task-detail__star"
                    :class="{'task-detail__star--active': task.importance > 0}"
                    :aria-label="task.importance > 0 ? '取消重要' : '标为重要'"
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

            <div
                class="task-detail__quick"
                role="group"
                aria-label="快捷操作"
            >
                <button
                    type="button"
                    class="quick-action"
                    @click="toggleMyDay"
                >
                    <span aria-hidden="true">☀</span>
                    {{ task.myDayOn ? '移出我的一天' : '加入我的一天' }}
                </button>
                <button
                    type="button"
                    class="quick-action"
                    @click="setDueToday"
                >
                    <span aria-hidden="true">📅</span>
                    今天到期
                </button>
                <button
                    type="button"
                    class="quick-action"
                    @click="setDueTomorrow"
                >
                    <span aria-hidden="true">📅</span>
                    明天到期
                </button>
                <button
                    v-if="task.dueAt"
                    type="button"
                    class="quick-action"
                    @click="clearDue"
                >
                    <span aria-hidden="true">✕</span>
                    清除到期
                </button>
                <button
                    type="button"
                    class="quick-action"
                    @click="focusNotes"
                >
                    <span aria-hidden="true">📝</span>
                    备注
                </button>
                <label class="quick-repeat">
                    <span aria-hidden="true">↻</span>
                    <CaomeiSelect
                        :model-value="repeatValue"
                        :options="repeatOptions"
                        @update:model-value="changeRepeat"
                    />
                </label>
                <button
                    v-if="task.rrule"
                    type="button"
                    class="quick-action"
                    @click="skipCurrent"
                >
                    跳过本次
                </button>
            </div>

            <p
                v-if="actionError || repeatError"
                class="task-detail__action-error"
                role="alert"
            >
                {{ actionError || repeatError }}
            </p>

            <section class="task-detail__section">
                <h3>步骤 <span>{{ stepProgress }}</span></h3>
                <ul v-if="task.steps.length" class="step-list">
                    <li
                        v-for="step in task.steps"
                        :key="step.id"
                        class="step-item"
                    >
                        <button
                            type="button"
                            class="step-item__check"
                            :class="{'step-item__check--done': step.done}"
                            :aria-label="step.done ? '标记步骤未完成' : '完成步骤'"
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
                        <input
                            class="step-item__title"
                            :class="{'step-item__title--done': step.done}"
                            :value="step.title"
                            maxlength="500"
                            aria-label="步骤内容"
                            @change="renameStep(step.id, $event)"
                        >
                        <button
                            type="button"
                            class="step-item__delete"
                            aria-label="删除步骤"
                            @click="removeTaskStep(step.id)"
                        >
                            ×
                        </button>
                    </li>
                </ul>
                <form class="step-add" @submit.prevent="submitStep">
                    <input
                        v-model="stepDraft"
                        class="step-add__input"
                        type="text"
                        maxlength="500"
                        placeholder="添加步骤"
                        aria-label="新步骤"
                    >
                    <CaomeiButton
                        type="submit"
                        size="sm"
                        variant="ghost"
                        :disabled="!stepDraft.trim()"
                        :loading="addingStep"
                    >
                        添加
                    </CaomeiButton>
                </form>
            </section>

            <section class="task-detail__section">
                <h3>标签</h3>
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
                            type="button"
                            class="tag-chip__remove"
                            :aria-label="`移除标签 ${tag.name}`"
                            @click="removeTag(tag.id)"
                        >
                            ×
                        </button>
                    </span>
                    <span v-if="!task.tags.length" class="tag-list__empty">还没有标签</span>
                </div>
                <form class="tag-add" @submit.prevent="submitTag">
                    <input
                        v-model="tagDraft"
                        class="tag-add__input"
                        type="text"
                        maxlength="40"
                        placeholder="添加标签，回车保存"
                        aria-label="新标签"
                    >
                    <CaomeiButton
                        type="submit"
                        size="sm"
                        variant="ghost"
                        :disabled="!tagDraft.trim()"
                        :loading="tagSaving"
                    >
                        添加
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

            <label class="task-detail__field">
                <span>指派给</span>
                <CaomeiSelect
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
                <span>备注</span>
                <textarea
                    ref="notesRef"
                    v-model="notesDraft"
                    class="task-detail__notes"
                    rows="4"
                    maxlength="20000"
                    placeholder="添加备注"
                    @blur="saveNotes"
                />
            </label>

            <ReminderCard :task-id="taskId" />

            <TaskAttachments :task-id="taskId" />

            <section class="task-detail__section">
                <h3>计划</h3>
                <dl class="task-detail__meta">
                    <div>
                        <dt>到期</dt>
                        <dd>{{ task.dueAt ? `${formatDueLabel(task.dueAt)}（${formatDateTime(task.dueAt)}）` : '未设置' }}</dd>
                    </div>
                    <div>
                        <dt>我的一天</dt>
                        <dd>{{ task.myDayOn ?? '未加入' }}</dd>
                    </div>
                    <div v-if="task.rrule">
                        <dt>重复</dt>
                        <dd>{{ repeatLabel }}</dd>
                    </div>
                    <div v-if="task.nextOccurrenceAt">
                        <dt>下一次</dt>
                        <dd>{{ formatDateTime(task.nextOccurrenceAt) }}</dd>
                    </div>
                    <div>
                        <dt>创建时间</dt>
                        <dd>{{ formatDateTime(task.createdAt) }}</dd>
                    </div>
                </dl>
            </section>

            <div class="task-detail__footer">
                <CaomeiButton
                    variant="ghost"
                    tone="danger"
                    @click="deleteOpen = true"
                >
                    删除任务
                </CaomeiButton>
            </div>
        </template>

        <CaomeiDialog
            :open="customRepeatOpen"
            title="自定义重复"
            size="sm"
            @update:open="customRepeatOpen = $event"
        >
            <label class="task-detail__field">
                <span>RRULE</span>
                <CaomeiInput
                    v-model="customRule"
                    placeholder="例如：FREQ=WEEKLY;BYDAY=MO,WE"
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
                        取消
                    </CaomeiButton>
                    <CaomeiButton
                        variant="primary"
                        :loading="repeatSaving"
                        @click="saveCustomRepeat"
                    >
                        保存
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>

        <CaomeiDialog
            :open="deleteOpen"
            title="删除任务"
            size="sm"
            @update:open="deleteOpen = $event"
        >
            <p class="task-detail__state">
                删除后任务进入回收站，可在此后恢复。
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
                        取消
                    </CaomeiButton>
                    <CaomeiButton
                        tone="danger"
                        :loading="deleting"
                        @click="confirmDelete"
                    >
                        删除
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>
    </aside>
</template>

<script setup lang="ts">
import type { TaskDto } from '~~/shared/types/tasks'
import type { ListMemberDto } from '~~/shared/types/lists'
import {
    addDaysKey,
    currentTimeZone,
    formatDueLabel,
    localDateKey,
    localDayStartIso,
} from '~~/shared/utils/dates'

const props = defineProps<{
    taskId: string
    standalone?: boolean
}>()

const emit = defineEmits<{
    close: []
    updated: [task: TaskDto]
    deleted: []
}>()

const { task, loading, error, load, update, addStep, updateStep, removeStep, skip, setTags, remove } = useTaskDetail(() => props.taskId)
const { tags: allTags, refresh: refreshTags, create: createTag } = useTags()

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
const notesRef = ref<HTMLTextAreaElement | null>(null)
const members = ref<ListMemberDto[]>([])
const assigneeSaving = ref(false)
const assigneeError = ref('')

const assigneeOptions = computed(() => [
    { label: '未指派', value: '' },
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
            ? (reason as { statusMessage?: string }).statusMessage ?? '指派失败'
            : '离线时暂不支持指派，请联网后重试'
    } finally {
        assigneeSaving.value = false
    }
}

const repeatOptions = [
    { label: '不重复', value: 'none' },
    { label: '每天', value: 'FREQ=DAILY' },
    { label: '工作日', value: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' },
    { label: '每周', value: 'FREQ=WEEKLY' },
    { label: '每月', value: 'FREQ=MONTHLY' },
    { label: '每年', value: 'FREQ=YEARLY' },
    { label: '自定义', value: 'custom' },
]

const repeatValue = computed(() => {
    const rule = task.value?.rrule
    if (!rule) {
        return 'none'
    }
    return repeatOptions.some((option) => option.value === rule && option.value !== 'custom')
        ? rule
        : 'custom'
})

const repeatLabel = computed(() => {
    const option = repeatOptions.find((item) => item.value === task.value?.rrule)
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
    await runAction(() => update({ status: task.value?.status === 'done' ? 'todo' : 'done' }))
}

async function toggleStar(): Promise<void> {
    if (!task.value) {
        return
    }
    await runAction(() => update({ importance: task.value?.importance ? 0 : 1 }))
}

const todayKey = computed(() => localDateKey())
const tomorrowKey = computed(() => addDaysKey(todayKey.value, 1))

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
        repeatError.value = 'RRULE 不能为空'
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

function focusNotes(): void {
    notesRef.value?.focus()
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
    } finally {
        deleting.value = false
    }
}

function formatDateTime(value: string): string {
    return new Intl.DateTimeFormat('zh-CN', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value))
}
</script>

<style scoped lang="scss">
.task-detail {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 20px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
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
    flex-wrap: wrap;
    gap: 8px;
}

.quick-action {
    display: inline-flex;
    min-height: 40px;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
}

.quick-action:hover {
    background: var(--caomei-color-bg-elevated);
}

.quick-repeat {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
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

.step-add {
    display: flex;
    align-items: center;
    gap: 4px;
}

.step-add__input {
    min-width: 0;
    min-height: 40px;
    flex: 1;
    padding: 4px 8px;
    border: 1px solid transparent;
    border-radius: var(--caomei-radius-sm);
    background: transparent;
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 14px;
}

.step-add__input:focus {
    border-color: var(--caomei-color-control-border);
    background: var(--caomei-color-bg);
    outline: none;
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

.tag-add {
    display: flex;
    align-items: center;
    gap: 4px;
}

.tag-add__input {
    min-width: 0;
    min-height: 40px;
    flex: 1;
    padding: 4px 8px;
    border: 1px solid transparent;
    border-radius: var(--caomei-radius-sm);
    background: transparent;
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 14px;
}

.tag-add__input:focus {
    border-color: var(--caomei-color-control-border);
    background: var(--caomei-color-bg);
    outline: none;
}

.task-detail__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 600;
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
}
</style>
