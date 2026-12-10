<template>
    <section class="reminder-card" :aria-label="t('reminders.title')">
        <h3>{{ t('reminders.title') }}</h3>
        <ul v-if="reminders.length" class="reminder-list">
            <li
                v-for="reminder in reminders"
                :key="reminder.id"
                class="reminder-item"
            >
                <div class="reminder-item__body">
                    <p class="reminder-item__label">
                        {{ reminderLabel(reminder) }}
                    </p>
                    <p class="reminder-item__meta">
                        {{ channelsLabel(reminder.channels) }}
                    </p>
                </div>
                <div v-if="!readonly" class="reminder-item__actions">
                    <button
                        type="button"
                        class="reminder-action"
                        @click="editReminder(reminder)"
                    >
                        {{ t('reminders.edit') }}
                    </button>
                    <button
                        type="button"
                        class="reminder-action reminder-action--danger"
                        @click="removeReminder(reminder.id)"
                    >
                        {{ t('reminders.delete') }}
                    </button>
                </div>
            </li>
        </ul>
        <p v-else class="reminder-empty">
            {{ t('reminders.empty') }}
        </p>

        <form
            v-if="!readonly"
            class="reminder-form"
            @submit.prevent="saveReminder"
        >
            <div class="reminder-form__grid">
                <label class="reminder-field">
                    <span>{{ t('reminders.type') }}</span>
                    <CaomeiSelect
                        v-model="anchor"
                        :options="anchorOptions"
                        :aria-label="t('reminders.typeAria')"
                    />
                </label>
                <label v-if="anchor !== 'absolute'" class="reminder-field">
                    <span>{{ t('reminders.offset') }}</span>
                    <CaomeiInputNumber
                        v-model="offsetMinutesValue"
                        :min="0"
                        :max="525600"
                        :step="1"
                        :use-grouping="false"
                        :aria-label="t('reminders.offsetAria')"
                    />
                </label>
                <label v-else class="reminder-field">
                    <span>{{ t('reminders.time') }}</span>
                    <CaomeiDatePicker
                        v-model="absoluteDate"
                        selection-mode="single"
                        show-time
                        hour-format="24"
                        :placeholder="t('reminders.timePlaceholder')"
                        :aria-label="t('reminders.timeAria')"
                    />
                </label>
            </div>

            <fieldset class="reminder-channels">
                <legend>{{ t('reminders.channels') }}</legend>
                <p v-if="!configuringChannels && !hasExternalChannels" class="reminder-hint reminder-hint--channels">
                    {{ t('reminders.noExternalChannels') }}
                    <NuxtLink to="/settings">
                        {{ t('reminders.configureChannels') }}
                    </NuxtLink>
                </p>
                <CaomeiCheckbox
                    v-for="channel in channelOptions"
                    :key="channel.value"
                    v-model="selectedChannels"
                    :value="channel.value"
                    :text="channel.label"
                    class="reminder-channel"
                />
            </fieldset>

            <p
                v-if="anchorHint"
                class="reminder-hint reminder-hint--anchor"
            >
                {{ anchorHint }}
            </p>

            <p
                v-if="error"
                class="reminder-error"
                role="alert"
            >
                {{ error }}
            </p>

            <div class="reminder-form__actions">
                <CaomeiButton
                    type="submit"
                    variant="primary"
                    :loading="saving"
                >
                    {{ editingId ? t('reminders.saveEdit') : t('reminders.add') }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="editingId"
                    type="button"
                    variant="ghost"
                    @click="resetForm"
                >
                    {{ t('reminders.cancel') }}
                </CaomeiButton>
            </div>
        </form>
    </section>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { ReminderAnchor, ReminderChannel, ReminderDto } from '~~/shared/types/reminders'
import type { NotificationChannelDto } from '~~/shared/types/channels'
import { channelDefinitions } from '~~/shared/channels/registry'
import { isSameReminderSlot, uniqueChannels } from '~/lib/reminder-slot'

const props = defineProps<{
    taskId: string
    readonly?: boolean
    /** 任务是否已设置到期日期 / 开始时间：相对提醒需要对应的来源。 */
    hasDue?: boolean
    hasScheduled?: boolean
}>()

const requestFetch = useRequestFetch()
const reminders = ref<ReminderDto[]>([])
const anchor = ref<ReminderAnchor>('due')
const offsetMinutes = ref(30)
const absoluteDate = ref<Date | null>(null)
const selectedChannels = ref<ReminderChannel[]>(['webpush'])
const editingId = ref('')
const saving = ref(false)
const error = ref('')

const offsetMinutesValue = computed({
    get: () => offsetMinutes.value,
    set: (value: number | null) => {
        offsetMinutes.value = value ?? 0
    },
})

const anchorOptions = computed<Array<{ label: string, value: ReminderAnchor }>>(() => [
    { label: t('reminders.anchorDue'), value: 'due' },
    { label: t('reminders.anchorScheduled'), value: 'scheduled_start' },
    { label: t('reminders.anchorAbsolute'), value: 'absolute' },
])

const channelLabelByKind = new Map<ReminderChannel, string>([
    ['webpush', t('reminders.webpush')],
    ...channelDefinitions.map((definition) => [definition.kind, t(definition.labelKey)] as [ReminderChannel, string]),
])

// 只列「已经配置」的通道：没配置的通道推不出去，列出来只会制造噪音。
const configuredKinds = ref<string[]>([])
const configuringChannels = ref(true)

/**
 * 浏览器推送始终可选（无需配置）；外部通道只显示设置页已添加的。
 * 正在编辑的提醒若引用了已删除的通道，额外补回并标注「未配置」，方便取消勾选。
 */
const channelOptions = computed<Array<{ label: string, value: ReminderChannel }>>(() => {
    const options: Array<{ label: string, value: ReminderChannel }> = [
        { label: channelLabelByKind.get('webpush') ?? t('reminders.webpush'), value: 'webpush' },
    ]
    for (const kind of configuredKinds.value) {
        const value = kind as ReminderChannel
        if (value === 'webpush' || options.some((option) => option.value === value)) {
            continue
        }
        options.push({ label: channelLabelByKind.get(value) ?? kind, value })
    }
    for (const channel of selectedChannels.value) {
        if (!options.some((option) => option.value === channel)) {
            options.push({
                label: t('reminders.unconfiguredChannel', { name: channelLabelByKind.get(channel) ?? channel }),
                value: channel,
            })
        }
    }
    return options
})
const channelLabels = computed(() => new Map<ReminderChannel, string>(channelLabelByKind))

const hasExternalChannels = computed(() => configuredKinds.value.length > 0)

async function loadChannels(): Promise<void> {
    try {
        const channels = await requestFetch<NotificationChannelDto[]>('/api/notification-channels')
        configuredKinds.value = channels.map((channel) => channel.kind)
    } catch {
        configuredKinds.value = []
    } finally {
        configuringChannels.value = false
    }
}

function reminderLabel(reminder: ReminderDto): string {
    if (reminder.anchor === 'absolute') {
        return reminder.absoluteAt
            ? t('reminders.absoluteAt', { time: formatDateTime(reminder.absoluteAt) })
            : t('reminders.absolute')
    }
    const minutes = Math.round(Math.abs(reminder.offsetSeconds ?? 0) / 60)
    const prefix = reminder.anchor === 'due' ? t('reminders.anchorDue') : t('reminders.anchorScheduled')
    return minutes === 0
        ? (reminder.anchor === 'due' ? t('reminders.dueAt') : t('reminders.startAt'))
        : t('reminders.minutes', { prefix, minutes })
}

function channelsLabel(channels: ReminderDto['channels']): string {
    return channels.map((channel) => channelLabels.value.get(channel) ?? channel).join(' → ')
}

const { dateTime } = useAppDate()

function formatDateTime(value: string): string {
    return dateTime(value)
}

async function load(): Promise<void> {
    try {
        reminders.value = await requestFetch<ReminderDto[]>(`/api/tasks/${props.taskId}/reminders`)
    } catch {
        reminders.value = []
    }
}

function resetForm(): void {
    editingId.value = ''
    anchor.value = 'due'
    offsetMinutes.value = 30
    absoluteDate.value = null
    selectedChannels.value = ['webpush']
    error.value = ''
}

function editReminder(reminder: ReminderDto): void {
    editingId.value = reminder.id
    anchor.value = reminder.anchor
    offsetMinutes.value = Math.abs(reminder.offsetSeconds ?? 0) / 60
    absoluteDate.value = reminder.absoluteAt ? new Date(reminder.absoluteAt) : null
    selectedChannels.value = [...reminder.channels]
    error.value = ''
}

/**
 * 相对锚点必须有来源：到期 / 开始时间都没设置时，提醒时间无从计算。
 */
const anchorHint = computed(() => {
    if (anchor.value === 'due' && props.hasDue === false) {
        return t('reminders.missingDue')
    }
    if (anchor.value === 'scheduled_start' && props.hasScheduled === false) {
        return t('reminders.missingScheduled')
    }
    return ''
})

async function saveReminder(): Promise<void> {
    if (saving.value) {
        return
    }
    if (selectedChannels.value.length === 0) {
        error.value = t('reminders.noChannel')
        return
    }
    if (anchorHint.value) {
        error.value = anchorHint.value
        return
    }
    if (anchor.value === 'absolute' && !absoluteDate.value) {
        error.value = t('reminders.chooseTime')
        return
    }
    const slot = {
        anchor: anchor.value,
        offsetSeconds: anchor.value === 'absolute' ? null : -Math.abs(offsetMinutes.value) * 60,
        absoluteAt: anchor.value === 'absolute' && absoluteDate.value ? absoluteDate.value.toISOString() : null,
    }
    // 同一时间点只允许一条提醒：重复添加会让同一渠道在同一时刻推多次。
    const duplicated = reminders.value.some((reminder) => reminder.id !== editingId.value
        && isSameReminderSlot(reminder, slot))
    if (duplicated) {
        error.value = t('reminders.duplicate')
        return
    }
    saving.value = true
    error.value = ''
    try {
        const payload = {
            anchor: slot.anchor,
            offsetSeconds: slot.offsetSeconds,
            absoluteAt: slot.absoluteAt,
            channels: uniqueChannels(selectedChannels.value),
            escalateAfterSeconds: 300,
        }
        if (editingId.value) {
            await requestFetch(`/api/tasks/${props.taskId}/reminders/${editingId.value}`, {
                method: 'PUT',
                body: payload,
            })
        } else {
            await requestFetch(`/api/tasks/${props.taskId}/reminders`, {
                method: 'POST',
                body: payload,
            })
        }
        resetForm()
        await load()
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    } finally {
        saving.value = false
    }
}

async function removeReminder(id: string): Promise<void> {
    error.value = ''
    try {
        await requestFetch(`/api/tasks/${props.taskId}/reminders/${id}`, { method: 'DELETE' })
        if (editingId.value === id) {
            resetForm()
        }
        await load()
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    }
}

onMounted(() => {
    void load()
    void loadChannels()
})
watch(() => props.taskId, () => {
    resetForm()
    void load()
})
</script>

<style scoped lang="scss">
.reminder-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.reminder-card h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
}

.reminder-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.reminder-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.reminder-item__body {
    min-width: 0;
}

.reminder-item__label {
    margin: 0;
    font-size: 14px;
}

.reminder-item__meta {
    margin: 2px 0 0;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.reminder-item__actions {
    display: flex;
    flex: 0 0 auto;
    gap: 2px;
}

.reminder-action {
    min-width: 36px;
    min-height: 36px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--caomei-radius-sm);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
}

.reminder-action:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
}

.reminder-action--danger:hover {
    color: var(--caomei-color-danger);
}

.reminder-empty {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.reminder-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.reminder-form__grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.reminder-field {
    display: flex;
    min-width: 140px;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.reminder-input {
    min-height: 40px;
    padding: 4px 8px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-sm);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 14px;
}

.reminder-input:focus {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.reminder-channels {
    display: flex;
    max-height: 132px;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 4px 12px;
    margin: 0;
    overflow-y: auto;
    padding: 0 4px 0 0;
    border: 0;

    // 通道数量只受「已配置」限制；限高避免后期渠道增加把表单拉长。
    scrollbar-width: thin;
}

.reminder-hint--channels {
    width: 100%;
}

.reminder-hint a {
    color: var(--caomei-color-primary);
}

.reminder-channels legend {
    width: 100%;
    margin-bottom: 2px;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

/* 提高特异性，避免与 caomei-ui 组件样式的加载顺序耦合 */
.reminder-channels .reminder-channel {
    display: inline-flex;
    min-height: 36px;
    align-items: center;
    gap: 4px;
    font-size: 13px;
}

.reminder-hint {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.reminder-error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.reminder-form__actions {
    display: flex;
    gap: 8px;
}

.reminder-form__actions :deep(.caomei-button) {
    padding: 0 16px;
}

@media (width <= 767px) {
    .reminder-action {
        min-width: 44px;
        min-height: 44px;
    }

    .reminder-form__actions :deep(.caomei-button) {
        min-height: 44px;
    }
}
</style>
