<template>
    <section class="reminder-card" aria-label="提醒">
        <h3>提醒</h3>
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
                <div class="reminder-item__actions">
                    <button
                        type="button"
                        class="reminder-action"
                        @click="editReminder(reminder)"
                    >
                        编辑
                    </button>
                    <button
                        type="button"
                        class="reminder-action reminder-action--danger"
                        @click="removeReminder(reminder.id)"
                    >
                        删除
                    </button>
                </div>
            </li>
        </ul>
        <p v-else class="reminder-empty">
            还没有提醒
        </p>

        <form class="reminder-form" @submit.prevent="saveReminder">
            <div class="reminder-form__grid">
                <label class="reminder-field">
                    <span>类型</span>
                    <CaomeiSelect
                        v-model="anchor"
                        :options="anchorOptions"
                        aria-label="提醒类型"
                    />
                </label>
                <label v-if="anchor !== 'absolute'" class="reminder-field">
                    <span>提前（分钟）</span>
                    <input
                        v-model.number="offsetMinutes"
                        class="reminder-input"
                        type="number"
                        min="0"
                        max="525600"
                        step="1"
                        aria-label="提前分钟数"
                    >
                </label>
                <label v-else class="reminder-field">
                    <span>时间</span>
                    <input
                        v-model="absoluteLocal"
                        class="reminder-input"
                        type="datetime-local"
                        aria-label="提醒时间"
                    >
                </label>
            </div>

            <fieldset class="reminder-channels">
                <legend>通道</legend>
                <label
                    v-for="channel in channelOptions"
                    :key="channel.value"
                    class="reminder-channel"
                >
                    <input
                        v-model="selectedChannels"
                        type="checkbox"
                        :value="channel.value"
                    >
                    <span>{{ channel.label }}</span>
                </label>
            </fieldset>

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
                    size="sm"
                    variant="primary"
                    :loading="saving"
                >
                    {{ editingId ? '保存修改' : '添加提醒' }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="editingId"
                    type="button"
                    size="sm"
                    variant="ghost"
                    @click="resetForm"
                >
                    取消
                </CaomeiButton>
            </div>
        </form>
    </section>
</template>

<script setup lang="ts">
import type { ReminderDto } from '~~/shared/types/reminders'

const props = defineProps<{
    taskId: string
}>()

const requestFetch = useRequestFetch()
const reminders = ref<ReminderDto[]>([])
const anchor = ref<'due' | 'scheduled_start' | 'absolute'>('due')
const offsetMinutes = ref(30)
const absoluteLocal = ref('')
const selectedChannels = ref<ReminderDto['channels']>(['webpush'])
const editingId = ref('')
const saving = ref(false)
const error = ref('')

const anchorOptions = [
    { label: '到期前', value: 'due' },
    { label: '计划开始前', value: 'scheduled_start' },
    { label: '绝对时间', value: 'absolute' },
]

const channelOptions = [
    { label: '浏览器推送', value: 'webpush' },
    { label: '飞书', value: 'feishu' },
    { label: 'Server 酱', value: 'serverchan' },
    { label: '邮件', value: 'email' },
    { label: 'ntfy', value: 'ntfy' },
]

const channelLabels = new Map(channelOptions.map((channel) => [channel.value, channel.label]))

function reminderLabel(reminder: ReminderDto): string {
    if (reminder.anchor === 'absolute') {
        return reminder.absoluteAt
            ? `绝对时间 ${formatDateTime(reminder.absoluteAt)}`
            : '绝对时间'
    }
    const minutes = Math.round(Math.abs(reminder.offsetSeconds ?? 0) / 60)
    const prefix = reminder.anchor === 'due' ? '到期前' : '计划开始前'
    return minutes === 0 ? (reminder.anchor === 'due' ? '到期时' : '计划开始时') : `${prefix} ${minutes} 分钟`
}

function channelsLabel(channels: ReminderDto['channels']): string {
    return channels.map((channel) => channelLabels.get(channel) ?? channel).join(' → ')
}

function formatDateTime(value: string): string {
    return new Intl.DateTimeFormat('zh-CN', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value))
}

function toLocalInput(value: string): string {
    const date = new Date(value)
    const pad = (part: number): string => String(part).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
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
    absoluteLocal.value = ''
    selectedChannels.value = ['webpush']
    error.value = ''
}

function editReminder(reminder: ReminderDto): void {
    editingId.value = reminder.id
    anchor.value = reminder.anchor
    offsetMinutes.value = Math.abs(reminder.offsetSeconds ?? 0) / 60
    absoluteLocal.value = reminder.absoluteAt ? toLocalInput(reminder.absoluteAt) : ''
    selectedChannels.value = [...reminder.channels]
    error.value = ''
}

async function saveReminder(): Promise<void> {
    if (saving.value) {
        return
    }
    if (selectedChannels.value.length === 0) {
        error.value = '至少选择一个通道'
        return
    }
    if (anchor.value === 'absolute' && !absoluteLocal.value) {
        error.value = '请选择提醒时间'
        return
    }
    saving.value = true
    error.value = ''
    try {
        const payload = {
            anchor: anchor.value,
            offsetSeconds: anchor.value === 'absolute' ? null : -Math.abs(offsetMinutes.value) * 60,
            absoluteAt: anchor.value === 'absolute' ? new Date(absoluteLocal.value).toISOString() : null,
            channels: selectedChannels.value,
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

onMounted(load)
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
    min-width: 44px;
    min-height: 44px;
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
    flex-wrap: wrap;
    gap: 4px 12px;
    margin: 0;
    padding: 0;
    border: 0;
}

.reminder-channels legend {
    width: 100%;
    margin-bottom: 2px;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.reminder-channel {
    display: inline-flex;
    min-height: 36px;
    align-items: center;
    gap: 4px;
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
    min-height: 44px;
}
</style>
