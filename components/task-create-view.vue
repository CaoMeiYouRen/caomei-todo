<template>
    <div class="task-create-page">
        <button
            type="button"
            class="task-create-page__back"
            :aria-label="t('tasks.back')"
            @click="cancel"
        >
            <span aria-hidden="true">←</span>
            {{ t('tasks.back') }}
        </button>

        <form
            class="task-create"
            :aria-label="t('tasks.createAria')"
            @submit.prevent="submit"
        >
            <header class="task-create__header">
                <h1>{{ t('tasks.newTask') }}</h1>
                <p>{{ t('tasks.newTaskDesc') }}</p>
            </header>

            <p v-if="!listOptions.length" class="task-create__state">
                {{ t('tasks.noWritableLists') }}
                <NuxtLink to="/lists">{{ t('nav.lists') }}</NuxtLink>
            </p>

            <template v-else>
                <div class="task-create__title-row">
                    <CaomeiInput
                        v-model="title"
                        class="task-create__title-input"
                        maxlength="500"
                        :placeholder="t('tasks.newTaskPlaceholder')"
                        :aria-label="t('tasks.titleField')"
                    />
                    <button
                        type="button"
                        class="task-create__star"
                        :class="{'task-create__star--active': important}"
                        :aria-label="important ? t('tasks.unstar') : t('tasks.star')"
                        :aria-pressed="important"
                        @click="important = !important"
                    >
                        <span aria-hidden="true">{{ important ? '★' : '☆' }}</span>
                    </button>
                </div>

                <label class="task-create__field">
                    <span>{{ t('tasks.listField') }}</span>
                    <CaomeiSelect
                        v-model="listId"
                        :options="listOptions"
                        :aria-label="t('tasks.listField')"
                    />
                </label>

                <div class="task-create__schedule">
                    <div class="task-create__date-row">
                        <span class="task-create__field-label">{{ t('tasks.due') }}</span>
                        <CaomeiDatePicker
                            v-model="dueDate"
                            class="task-create__date-picker"
                            selection-mode="single"
                            :placeholder="t('tasks.duePlaceholder')"
                            :aria-label="t('tasks.dueAria')"
                        />
                        <div class="task-create__date-actions">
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
                                v-if="dueDate"
                                type="button"
                                class="link-action link-action--muted"
                                @click="dueDate = null"
                            >
                                {{ t('tasks.clearDueShort') }}
                            </button>
                        </div>
                    </div>
                    <div class="task-create__date-row">
                        <span class="task-create__field-label">{{ t('tasks.scheduledStart') }}</span>
                        <CaomeiDatePicker
                            v-model="startDate"
                            class="task-create__date-picker"
                            selection-mode="single"
                            show-time
                            hour-format="24"
                            :placeholder="t('tasks.startPlaceholder')"
                            :aria-label="t('tasks.startAria')"
                        />
                        <div v-if="startDate" class="task-create__date-actions">
                            <button
                                type="button"
                                class="link-action link-action--muted"
                                @click="startDate = null"
                            >
                                {{ t('tasks.clearDueShort') }}
                            </button>
                        </div>
                    </div>
                </div>

                <div class="task-create__quick">
                    <label class="task-create__switch">
                        <CaomeiSwitch
                            :model-value="inMyDay"
                            :label="t('tasks.addMyDay')"
                            @update:model-value="inMyDay = Boolean($event)"
                        />
                        <span>{{ t('tasks.addMyDay') }}</span>
                    </label>
                    <label class="task-create__quick-select">
                        <span>{{ t('tasks.repeat') }}</span>
                        <CaomeiSelect
                            v-model="repeatValue"
                            :options="repeatOptions"
                            :aria-label="t('tasks.repeat')"
                        />
                    </label>
                    <label v-if="repeatValue === 'custom'" class="task-create__quick-select">
                        <span>RRULE</span>
                        <CaomeiInput
                            v-model="customRule"
                            maxlength="1000"
                            :placeholder="t('tasks.repeatRulePlaceholder')"
                            :aria-label="t('tasks.customRepeat')"
                        />
                    </label>
                </div>

                <label class="task-create__field">
                    <span>{{ t('tasks.notes') }}</span>
                    <textarea
                        v-model="notes"
                        class="task-create__notes"
                        rows="4"
                        maxlength="20000"
                        :placeholder="t('tasks.notesPlaceholder')"
                    />
                </label>

                <section class="task-create__section">
                    <h3>{{ t('tasks.steps') }} <span>{{ steps.length }}</span></h3>
                    <ul v-if="steps.length" class="task-create__step-list">
                        <li
                            v-for="(item, index) in steps"
                            :key="`${item}-${index}`"
                            class="task-create__step-item"
                        >
                            <span>{{ item }}</span>
                            <button
                                type="button"
                                class="task-create__remove"
                                :aria-label="`${t('tasks.deleteStep')} ${item}`"
                                @click="removeStep(index)"
                            >
                                ×
                            </button>
                        </li>
                    </ul>
                    <div class="task-create__inline-form">
                        <input
                            v-model="stepDraft"
                            class="task-create__inline-input"
                            type="text"
                            maxlength="500"
                            :placeholder="t('tasks.addStepPlaceholder')"
                            :aria-label="t('tasks.newStep')"
                            @keydown.enter.prevent="addStepDraft"
                        >
                        <CaomeiButton
                            type="button"
                            size="sm"
                            variant="ghost"
                            :disabled="!stepDraft.trim()"
                            @click="addStepDraft"
                        >
                            {{ t('tasks.add') }}
                        </CaomeiButton>
                    </div>
                </section>

                <section class="task-create__section">
                    <h3>{{ t('tasks.tags') }}</h3>
                    <div v-if="allTags.length" class="task-create__tag-options">
                        <CaomeiCheckbox
                            v-for="tag in allTags"
                            :key="tag.id"
                            v-model="selectedTagIds"
                            :value="tag.id"
                            :text="tag.name"
                        />
                    </div>
                    <div v-if="newTagNames.length" class="tag-list">
                        <span
                            v-for="name in newTagNames"
                            :key="name"
                            class="tag-chip"
                        >
                            {{ name }}
                            <button
                                type="button"
                                class="tag-chip__remove"
                                :aria-label="t('tasks.removeTag', {name})"
                                @click="removeNewTag(name)"
                            >×</button>
                        </span>
                    </div>
                    <div class="task-create__inline-form">
                        <input
                            v-model="newTagDraft"
                            class="task-create__inline-input"
                            type="text"
                            maxlength="40"
                            :placeholder="t('tasks.addTagPlaceholder')"
                            :aria-label="t('tasks.newTag')"
                            @keydown.enter.prevent="addNewTagDraft"
                        >
                        <CaomeiButton
                            type="button"
                            size="sm"
                            variant="ghost"
                            :disabled="!newTagDraft.trim()"
                            @click="addNewTagDraft"
                        >
                            {{ t('tasks.add') }}
                        </CaomeiButton>
                    </div>
                </section>

                <label class="task-create__field">
                    <span>{{ t('tasks.assignTo') }}</span>
                    <CaomeiSelect
                        v-model="assigneeId"
                        :options="assigneeOptions"
                        :aria-label="t('tasks.assignTo')"
                    />
                </label>

                <section class="task-create__section">
                    <h3>{{ t('reminders.title') }}</h3>
                    <ul v-if="reminderDrafts.length" class="task-create__reminder-list">
                        <li
                            v-for="(draft, index) in reminderDrafts"
                            :key="draft.key"
                            class="task-create__reminder-item"
                        >
                            <div>
                                <p>{{ reminderDraftLabel(draft) }}</p>
                                <p class="task-create__meta">
                                    {{ reminderChannelsLabel(draft.channels) }}
                                </p>
                            </div>
                            <button
                                type="button"
                                class="task-create__remove"
                                :aria-label="`${t('common.delete')} ${reminderDraftLabel(draft)}`"
                                @click="removeReminderDraft(index)"
                            >
                                ×
                            </button>
                        </li>
                    </ul>
                    <p v-else class="task-create__hint">
                        {{ t('reminders.empty') }}
                    </p>
                    <div class="task-create__reminder-form">
                        <div class="task-create__reminder-grid">
                            <label class="task-create__subfield">
                                <span>{{ t('reminders.type') }}</span>
                                <CaomeiSelect
                                    v-model="reminderAnchor"
                                    :options="reminderAnchorOptions"
                                    :aria-label="t('reminders.typeAria')"
                                />
                            </label>
                            <label v-if="reminderAnchor !== 'absolute'" class="task-create__subfield">
                                <span>{{ t('reminders.offset') }}</span>
                                <CaomeiInputNumber
                                    v-model="reminderOffsetMinutes"
                                    :min="0"
                                    :max="525600"
                                    :step="1"
                                    :use-grouping="false"
                                    :aria-label="t('reminders.offsetAria')"
                                />
                            </label>
                            <label v-else class="task-create__subfield">
                                <span>{{ t('reminders.time') }}</span>
                                <CaomeiDatePicker
                                    v-model="reminderAbsoluteDate"
                                    selection-mode="single"
                                    show-time
                                    hour-format="24"
                                    :placeholder="t('reminders.timePlaceholder')"
                                    :aria-label="t('reminders.timeAria')"
                                />
                            </label>
                        </div>
                        <fieldset class="task-create__channels">
                            <legend>{{ t('reminders.channels') }}</legend>
                            <p v-if="!configuringChannels && !configuredKinds.length" class="task-create__hint">
                                {{ t('reminders.noExternalChannels') }}
                                <NuxtLink to="/settings">{{ t('reminders.configureChannels') }}</NuxtLink>
                            </p>
                            <div class="task-create__channel-options">
                                <CaomeiCheckbox
                                    v-for="channel in reminderChannelOptions"
                                    :key="channel.value"
                                    v-model="reminderChannels"
                                    :value="channel.value"
                                    :text="channel.label"
                                />
                            </div>
                        </fieldset>
                        <p v-if="reminderAnchorHint" class="task-create__hint">
                            {{ reminderAnchorHint }}
                        </p>
                        <p
                            v-if="reminderError"
                            class="task-create__error"
                            role="alert"
                        >
                            {{ reminderError }}
                        </p>
                        <div>
                            <CaomeiButton
                                type="button"
                                size="sm"
                                variant="secondary"
                                @click="addReminderDraft"
                            >
                                {{ t('reminders.add') }}
                            </CaomeiButton>
                        </div>
                    </div>
                </section>

                <p
                    v-if="createError"
                    class="task-create__error"
                    role="alert"
                >
                    {{ createError }}
                </p>

                <div class="task-create__actions">
                    <CaomeiButton
                        type="button"
                        variant="secondary"
                        :disabled="submitting"
                        @click="cancel"
                    >
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        type="submit"
                        variant="primary"
                        :loading="submitting"
                    >
                        {{ t('tasks.saveTask') }}
                    </CaomeiButton>
                </div>
            </template>
        </form>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { TaskDto } from '~~/shared/types/tasks'
import type { CreateTaskInput } from '~~/shared/validation/tasks'
import type { ListMemberDto } from '~~/shared/types/lists'
import type { NotificationChannelDto } from '~~/shared/types/channels'
import type { ReminderAnchor, ReminderChannel } from '~~/shared/types/reminders'
import { channelDefinitions } from '~~/shared/channels/registry'
import { isSameReminderSlot, uniqueChannels } from '~/lib/reminder-slot'
import { resolveScheduledEnd } from '~/lib/task-schedule'
import {
    addDaysKey,
    currentTimeZone,
    localDateKey,
    localDayStartIso,
} from '~~/shared/utils/dates'

const route = useRoute()
const router = useRouter()
const requestFetch = useRequestFetch()
const { returnTo, navigateBack, detailLocation } = useTaskNavigation()
const { lists, refresh: refreshLists } = useLists()
const { tags: allTags, refresh: refreshTags, create: createTag } = useTags()
const { refresh: refreshSmartCounts } = useSmartListCounts()
const { refresh: refreshPreferences } = useUserPreferences()
const { dateTime } = useAppDate()

await Promise.all([refreshLists(), refreshTags(), refreshPreferences()])

function queryString(key: string): string {
    const value = route.query[key]
    return typeof value === 'string' ? value : ''
}

const queryMyDayOn = queryString('myDayOn')
const initialMyDayOn = /^\d{4}-\d{2}-\d{2}$/.test(queryMyDayOn)
    ? queryMyDayOn
    : (returnTo.value.startsWith('/smart/my-day') ? localDateKey() : '')
const queryDueAt = queryString('dueAt')
const initialDueDate = queryDueAt && !Number.isNaN(Date.parse(queryDueAt)) ? new Date(queryDueAt) : null
const initialDueTz = queryString('dueTz')
const initialImportant = queryString('importance') === '1' || returnTo.value.startsWith('/smart/important')

const editableLists = computed(() => lists.value.filter((item) => item.role !== 'viewer'))
const listOptions = computed(() => editableLists.value.map((item) => ({ label: item.name, value: item.id })))
const requestedListId = queryString('list')
const initialList = editableLists.value.find((item) => item.id === requestedListId) ?? editableLists.value[0]
const listId = ref(initialList?.id ?? '')

const title = ref('')
const notes = ref('')
const important = ref(initialImportant)
const inMyDay = ref(Boolean(initialMyDayOn))
const dueDate = ref<Date | null>(initialDueDate)
const startDate = ref<Date | null>(null)
const repeatValue = ref('none')
const customRule = ref('')
const members = ref<ListMemberDto[]>([])
const UNASSIGNED_ASSIGNEE = '__unassigned__'
const assigneeId = ref(UNASSIGNED_ASSIGNEE)
const steps = ref<string[]>([])
const stepDraft = ref('')
const selectedTagIds = ref<string[]>([])
const newTagNames = ref<string[]>([])
const newTagDraft = ref('')
const createError = ref('')
const submitting = ref(false)

const repeatOptions = computed(() => [
    { label: t('tasks.repeatNone'), value: 'none' },
    { label: t('tasks.repeatDaily'), value: 'FREQ=DAILY' },
    { label: t('tasks.repeatWeekdays'), value: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' },
    { label: t('tasks.repeatWeekly'), value: 'FREQ=WEEKLY' },
    { label: t('tasks.repeatMonthly'), value: 'FREQ=MONTHLY' },
    { label: t('tasks.repeatYearly'), value: 'FREQ=YEARLY' },
    { label: t('tasks.repeatCustom'), value: 'custom' },
])

const assigneeOptions = computed(() => [
    { label: t('tasks.unassigned'), value: UNASSIGNED_ASSIGNEE },
    ...members.value.map((member) => ({
        label: member.name || member.email || member.userId,
        value: member.userId,
    })),
])

watch(listId, async (value) => {
    assigneeId.value = UNASSIGNED_ASSIGNEE
    if (!value) {
        members.value = []
        return
    }
    try {
        members.value = await requestFetch<ListMemberDto[]>(`/api/lists/${value}/members`)
    } catch {
        members.value = []
    }
}, { immediate: true })

const reminderAnchor = ref<ReminderAnchor>('due')
const reminderOffsetMinutes = ref<number | null>(30)
const reminderAbsoluteDate = ref<Date | null>(null)
const reminderChannels = ref<ReminderChannel[]>(['webpush'])
const configuredKinds = ref<string[]>([])
const configuringChannels = ref(true)
const reminderError = ref('')
interface ReminderDraft {
    key: string
    anchor: ReminderAnchor
    offsetSeconds: number | null
    absoluteAt: string | null
    channels: ReminderChannel[]
}
const reminderDrafts = ref<ReminderDraft[]>([])
let reminderKeySeed = 0

const channelLabelByKind = computed(() => new Map<ReminderChannel, string>([
    ['webpush', t('reminders.webpush')],
    ...channelDefinitions.map((definition) => [definition.kind, t(definition.labelKey)] as [ReminderChannel, string]),
]))

const reminderAnchorOptions = computed(() => [
    { label: t('reminders.anchorDue'), value: 'due' },
    { label: t('reminders.anchorScheduled'), value: 'scheduled_start' },
    { label: t('reminders.anchorAbsolute'), value: 'absolute' },
])

const reminderChannelOptions = computed(() => {
    const options: Array<{ label: string, value: ReminderChannel }> = [
        { label: channelLabelByKind.value.get('webpush') ?? t('reminders.webpush'), value: 'webpush' },
    ]
    for (const kind of configuredKinds.value) {
        const value = kind as ReminderChannel
        if (value === 'webpush' || options.some((option) => option.value === value)) {
            continue
        }
        options.push({ label: channelLabelByKind.value.get(value) ?? kind, value })
    }
    return options
})

const reminderAnchorHint = computed(() => {
    if (reminderAnchor.value === 'due' && !dueDate.value) {
        return t('reminders.missingDue')
    }
    if (reminderAnchor.value === 'scheduled_start' && !startDate.value) {
        return t('reminders.missingScheduled')
    }
    return ''
})

onMounted(async () => {
    try {
        const channels = await requestFetch<NotificationChannelDto[]>('/api/notification-channels')
        configuredKinds.value = channels.map((channel) => channel.kind)
    } catch {
        configuredKinds.value = []
    } finally {
        configuringChannels.value = false
    }
})

function setDueToday(): void {
    dueDate.value = new Date(localDayStartIso(localDateKey()))
}

function setDueTomorrow(): void {
    dueDate.value = new Date(localDayStartIso(addDaysKey(localDateKey(), 1)))
}

function addStepDraft(): void {
    const value = stepDraft.value.trim()
    if (!value) {
        return
    }
    steps.value.push(value)
    stepDraft.value = ''
}

function removeStep(index: number): void {
    steps.value.splice(index, 1)
}

function addNewTagDraft(): void {
    const name = newTagDraft.value.trim()
    if (!name) {
        return
    }
    const existing = allTags.value.find((tag) => tag.name.toLowerCase() === name.toLowerCase())
    if (existing) {
        if (!selectedTagIds.value.includes(existing.id)) {
            selectedTagIds.value = [...selectedTagIds.value, existing.id]
        }
        newTagDraft.value = ''
        return
    }
    if (newTagNames.value.some((item) => item.toLowerCase() === name.toLowerCase())) {
        newTagDraft.value = ''
        return
    }
    newTagNames.value.push(name)
    newTagDraft.value = ''
}

function removeNewTag(name: string): void {
    newTagNames.value = newTagNames.value.filter((item) => item !== name)
}

function reminderDraftLabel(draft: Pick<ReminderDraft, 'anchor' | 'offsetSeconds' | 'absoluteAt'>): string {
    if (draft.anchor === 'absolute') {
        return draft.absoluteAt
            ? t('reminders.absoluteAt', { time: dateTime(draft.absoluteAt) })
            : t('reminders.absolute')
    }
    const minutes = Math.round(Math.abs(draft.offsetSeconds ?? 0) / 60)
    const prefix = draft.anchor === 'due' ? t('reminders.anchorDue') : t('reminders.anchorScheduled')
    return minutes === 0
        ? (draft.anchor === 'due' ? t('reminders.dueAt') : t('reminders.startAt'))
        : t('reminders.minutes', { prefix, minutes })
}

function reminderChannelsLabel(channels: ReminderChannel[]): string {
    return channels.map((channel) => channelLabelByKind.value.get(channel) ?? channel).join(' → ')
}

function addReminderDraft(): void {
    reminderError.value = ''
    const channels = uniqueChannels(reminderChannels.value)
    if (!channels.length) {
        reminderError.value = t('reminders.noChannel')
        return
    }
    if (reminderAnchorHint.value) {
        reminderError.value = reminderAnchorHint.value
        return
    }
    if (reminderAnchor.value === 'absolute' && !reminderAbsoluteDate.value) {
        reminderError.value = t('reminders.chooseTime')
        return
    }
    const slot = {
        anchor: reminderAnchor.value,
        offsetSeconds: reminderAnchor.value === 'absolute' ? null : -Math.abs(reminderOffsetMinutes.value ?? 0) * 60,
        absoluteAt: reminderAnchor.value === 'absolute' && reminderAbsoluteDate.value
            ? reminderAbsoluteDate.value.toISOString()
            : null,
    }
    if (reminderDrafts.value.some((item) => isSameReminderSlot(item, slot))) {
        reminderError.value = t('reminders.duplicate')
        return
    }
    reminderDrafts.value.push({
        key: `reminder-draft-${reminderKeySeed++}`,
        ...slot,
        channels,
    })
    reminderAbsoluteDate.value = null
}

function removeReminderDraft(index: number): void {
    reminderDrafts.value.splice(index, 1)
}

async function resolveTagIds(): Promise<string[]> {
    const ids = [...selectedTagIds.value]
    const names = [...newTagNames.value]
    const pending = newTagDraft.value.trim()
    if (pending) {
        names.push(pending)
    }
    for (const name of names) {
        let tag = allTags.value.find((item) => item.name.toLowerCase() === name.toLowerCase())
        tag ??= await createTag({ name })
        if (!ids.includes(tag.id)) {
            ids.push(tag.id)
        }
    }
    return ids
}

function validate(): string {
    if (!title.value.trim()) {
        return t('tasks.titleRequired')
    }
    if (!listId.value) {
        return t('tasks.listRequired')
    }
    if (repeatValue.value === 'custom' && !customRule.value.trim()) {
        return t('tasks.rruleEmpty')
    }
    for (const draft of reminderDrafts.value) {
        if (draft.anchor === 'due' && !dueDate.value) {
            return t('reminders.missingDue')
        }
        if (draft.anchor === 'scheduled_start' && !startDate.value) {
            return t('reminders.missingScheduled')
        }
        if (draft.anchor === 'absolute' && !draft.absoluteAt) {
            return t('reminders.chooseTime')
        }
    }
    return ''
}

function buildTaskPayload(): CreateTaskInput {
    const dueIso = dueDate.value ? localDayStartIso(localDateKey(dueDate.value)) : null
    const startIso = startDate.value ? startDate.value.toISOString() : null
    const rule = repeatValue.value === 'none'
        ? null
        : (repeatValue.value === 'custom' ? customRule.value.trim() : repeatValue.value)
    const payload: CreateTaskInput = {
        title: title.value.trim(),
        notes: notes.value.trim() ? notes.value : null,
        importance: important.value ? 1 : 0,
        dueAt: dueIso,
        dueTz: dueIso ? (initialDueTz || currentTimeZone()) : null,
        scheduledStart: startIso,
        scheduledEnd: startIso ? resolveScheduledEnd(startIso, null) : null,
        myDayOn: inMyDay.value ? (initialMyDayOn || localDateKey()) : null,
    }
    if (rule) {
        payload.rrule = rule
        payload.rruleDtstart = dueIso ?? new Date().toISOString()
        payload.tz = currentTimeZone()
    }
    return payload
}

async function rollbackCreatedTask(taskId: string): Promise<boolean> {
    try {
        await requestFetch(`/api/tasks/${taskId}`, { method: 'DELETE' })
        return true
    } catch {
        return false
    }
}

async function submit(): Promise<void> {
    if (submitting.value) {
        return
    }
    createError.value = validate()
    if (createError.value) {
        return
    }
    submitting.value = true
    let createdId = ''
    let writesCompleted = false
    try {
        const created = await requestFetch<TaskDto>(`/api/lists/${listId.value}/tasks`, {
            method: 'POST',
            body: buildTaskPayload(),
        })
        createdId = created.id
        for (const stepTitle of steps.value) {
            await requestFetch(`/api/tasks/${created.id}/steps`, {
                method: 'POST',
                body: { title: stepTitle },
            })
        }
        const tagIds = await resolveTagIds()
        if (tagIds.length) {
            await requestFetch(`/api/tasks/${created.id}/tags`, {
                method: 'PUT',
                body: { tagIds },
            })
        }
        for (const draft of reminderDrafts.value) {
            await requestFetch(`/api/tasks/${created.id}/reminders`, {
                method: 'POST',
                body: {
                    anchor: draft.anchor,
                    offsetSeconds: draft.offsetSeconds,
                    absoluteAt: draft.absoluteAt,
                    channels: draft.channels,
                    escalateAfterSeconds: 300,
                },
            })
        }
        if (assigneeId.value && assigneeId.value !== UNASSIGNED_ASSIGNEE) {
            await requestFetch(`/api/tasks/${created.id}/assignee`, {
                method: 'PUT',
                body: { userId: assigneeId.value },
            })
        }
        writesCompleted = true
        createdId = ''
        await Promise.all([refreshLists(true), refreshSmartCounts(), refreshTags(true)])
        await router.replace(detailLocation(created.id, returnTo.value))
    } catch (cause) {
        const baseMessage = apiErrorMessage(cause, t('tasks.createFailed'))
        if (writesCompleted) {
            createError.value = t('tasks.createIncompleteNavigation', { message: baseMessage })
            return
        }
        let cleanupFailed = false
        if (createdId) {
            cleanupFailed = !(await rollbackCreatedTask(createdId))
        }
        createError.value = cleanupFailed
            ? t('tasks.createPartialFailed', { message: baseMessage })
            : baseMessage
    } finally {
        submitting.value = false
    }
}

async function cancel(): Promise<void> {
    if (submitting.value) {
        return
    }
    await navigateBack()
}
</script>

<style scoped lang="scss">
.task-create-page {
    display: flex;
    width: 100%;
    max-width: 760px;
    flex-direction: column;
    gap: 8px;
    margin: 0 auto;
    padding: 16px;
}

.task-create-page__back {
    display: inline-flex;
    width: fit-content;
    min-height: 44px;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
}

.task-create-page__back:hover {
    color: var(--caomei-color-text);
}

.task-create {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 20px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.task-create__header h1 {
    margin: 0 0 4px;
    font-size: 24px;
    line-height: 1.3;
}

.task-create__header p,
.task-create__hint,
.task-create__state {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.task-create__state a,
.task-create__hint a {
    color: var(--caomei-color-primary);
}

.task-create__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
}

.task-create__title-row :deep(.caomei-input) {
    min-width: 0;
    flex: 1;
}

.task-create__star {
    display: inline-flex;
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 20px;
}

.task-create__star--active {
    border-color: var(--caomei-color-primary);
    color: var(--caomei-color-warning);
}

.task-create__star:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.task-create__field,
.task-create__quick-select,
.task-create__subfield {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 6px;
    color: var(--caomei-color-text);
    font-size: 14px;
    font-weight: 600;
}

.task-create__field :deep(.caomei-select__field),
.task-create__quick-select :deep(.caomei-select__field),
.task-create__subfield :deep(.caomei-select__field) {
    width: 100%;
    max-width: none;
}

.task-create__schedule {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.task-create__date-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.task-create__field-label {
    color: var(--caomei-color-text);
    font-size: 14px;
    font-weight: 600;
}

.task-create__date-picker {
    min-width: 0;
    flex: 1 1 200px;
}

.task-create__date-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
}

.task-create__quick {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px;
}

.task-create__switch {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    gap: 8px;
    color: var(--caomei-color-text);
    font-size: 14px;
    font-weight: 600;
}

.task-create__quick-select {
    min-width: 200px;
    flex: 1 1 220px;
}

.task-create__notes {
    width: 100%;
    min-height: 120px;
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

.task-create__notes:focus {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.task-create__section {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.task-create__section h3 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0;
    font-size: 14px;
    font-weight: 600;
}

.task-create__section h3 span {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    font-weight: 400;
}

.task-create__inline-form {
    display: flex;
    align-items: center;
    gap: 8px;
}

.task-create__inline-input {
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
}

.task-create__inline-input::placeholder {
    color: var(--caomei-color-text-muted);
    opacity: 1;
}

.task-create__inline-input:focus {
    border-color: var(--caomei-color-primary);
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.task-create__step-list,
.task-create__reminder-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.task-create__step-item,
.task-create__reminder-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
    font-size: 14px;
}

.task-create__reminder-item p {
    margin: 0;
}

.task-create__meta {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.task-create__remove {
    display: inline-flex;
    width: 36px;
    height: 36px;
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

.task-create__remove:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-danger);
}

.task-create__tag-options,
.task-create__channel-options {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
}

.task-create__reminder-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.task-create__reminder-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 8px;
}

.task-create__channels {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    border: 0;
}

.task-create__channels legend {
    margin-bottom: 4px;
    color: var(--caomei-color-text);
    font-size: 14px;
    font-weight: 600;
}

.task-create__error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.task-create__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
}

.link-action {
    min-height: 36px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--caomei-radius-sm);
    background: transparent;
    color: var(--caomei-color-primary);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
}

.link-action--muted {
    color: var(--caomei-color-text-muted);
}

.link-action:hover {
    background: var(--caomei-color-bg-elevated);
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

@media (width <= 767px) {
    .task-create-page {
        padding: 8px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .task-create {
        padding: 12px;
        border: 0;
        border-radius: 0;
    }

    .task-create__inline-input,
    .task-create__star,
    .task-create__remove,
    .link-action {
        min-height: 44px;
    }

    .task-create :deep(.caomei-field__control) {
        min-height: 44px;
    }

    .link-action {
        min-width: 44px;
    }

    .task-create__remove {
        width: 44px;
        height: 44px;
        flex-basis: 44px;
    }

    .task-create__quick-select {
        min-width: 0;
    }
}
</style>
