<template>
    <form class="add-task-row" @submit.prevent="submit">
        <button
            type="button"
            class="add-task-row__plus"
            :aria-label="t('tasks.newTaskFull')"
            :title="t('tasks.newTaskFull')"
            @click="emit('create')"
        >
            <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                aria-hidden="true"
            >
                <path
                    d="M12 5v14M5 12h14"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                />
            </svg>
        </button>
        <div class="add-task-row__field">
            <div
                v-if="tokens.length"
                class="add-task-row__highlight"
                aria-hidden="true"
                :style="{transform: `translateX(-${highlightOffset}px)`}"
            >
                <span
                    v-for="token in tokens"
                    :key="`${token.type}-${token.start}`"
                    :style="{left: `${token.start}ch`}"
                    class="add-task-row__token"
                    :class="`add-task-row__token--${token.type}`"
                >{{ title.slice(token.start, token.end) }}</span>
            </div>
            <input
                ref="inputRef"
                v-model="title"
                class="add-task-row__input"
                type="text"
                :placeholder="placeholder || t('tasks.addPlaceholder')"
                :disabled="saving"
                maxlength="500"
                :aria-label="t('tasks.newTitleAria')"
                @keydown="onKeydown"
                @scroll="onScroll"
            >
        </div>
        <CaomeiButton
            v-if="title.trim()"
            type="submit"
            variant="primary"
            :loading="saving"
        >
            {{ t('tasks.add') }}
        </CaomeiButton>
        <p
            v-if="error"
            class="add-task-row__error"
            role="alert"
        >
            {{ error }}
        </p>
    </form>
</template>

<script setup lang="ts">
import type { TaskDto } from '~~/shared/types/tasks'
import type { CreateTaskInput } from '~~/shared/validation/tasks'
import { describeQuickAdd, parseQuickAdd } from '~~/shared/quick-add'

const { t, d } = useI18n({ useScope: 'global' })

const props = withDefaults(defineProps<{
    listId: string
    placeholder?: string
    defaults?: Partial<CreateTaskInput>
}>(), {
    placeholder: '',
})

const emit = defineEmits<{
    created: [task: TaskDto]
    create: []
}>()

import { currentTimeZone } from '~~/shared/utils/dates'

const { create } = useTasks(() => props.listId)
const { refresh: refreshTags, create: createTag, findByName, assignToTask } = useTags()
const { state: quickAddState, refresh: refreshQuickAddSettings } = useQuickAddSettings()

const title = ref('')
const smartParse = computed(() => quickAddState.value.enabled)
const parsed = computed(() => smartParse.value ? parseQuickAdd(title.value) : null)
const tokens = computed(() => parsed.value?.tokens ?? [])
const highlightOffset = ref(0)

function onScroll(event: Event): void {
    highlightOffset.value = (event.currentTarget as HTMLInputElement).scrollLeft
}
const highlightSegments = computed(() => {
    const segments: Array<{ start: number, text: string, type?: string }> = []
    let cursor = 0
    for (const token of tokens.value) {
        if (token.start > cursor) {
            segments.push({ start: cursor, text: title.value.slice(cursor, token.start) })
        }
        segments.push({ start: token.start, text: title.value.slice(token.start, token.end), type: token.type })
        cursor = token.end
    }
    if (cursor < title.value.length) {
        segments.push({ start: cursor, text: title.value.slice(cursor) })
    }
    return segments
})
const preview = computed(() => {
    if (!title.value.trim() || !parsed.value) {
        return []
    }
    return describeQuickAdd(parsed.value, {
        dateFormatter: (date) => d(date, 'short'),
        importantLabel: t('nav.important'),
    })
})
const saving = ref(false)
const error = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

async function submit(): Promise<void> {
    const value = title.value.trim()
    if (!value || saving.value) {
        return
    }
    saving.value = true
    error.value = ''
    try {
        const result = smartParse.value ? parseQuickAdd(value) : null
        let created = await create({
            ...props.defaults,
            title: result?.title ?? value,
            importance: result?.importance ?? props.defaults?.importance,
            dueAt: result?.dueAt ?? props.defaults?.dueAt,
            dueTz: result?.dueAt ? result.dueTz : props.defaults?.dueTz,
            rrule: result?.rrule ?? props.defaults?.rrule,
            tz: result?.rrule ? currentTimeZone() : props.defaults?.tz,
        })
        if (result?.tagNames.length) {
            await refreshTags(true)
            const tagIds: string[] = []
            for (const name of result.tagNames) {
                let tag = findByName(name)
                tag ??= await createTag({ name })
                tagIds.push(tag.id)
            }
            const tags = await assignToTask(created.id, tagIds)
            created = { ...created, tags }
        }
        emit('created', created)
        title.value = ''
        await nextTick()
        inputRef.value?.focus()
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    } finally {
        saving.value = false
    }
}

function onKeydown(event: KeyboardEvent): void {
    if (!smartParse.value || event.key !== 'Backspace' || event.isComposing) {
        return
    }
    const input = inputRef.value
    const caret = input?.selectionStart
    if (!input || caret === null || caret !== input.selectionEnd) {
        return
    }
    const token = tokens.value.find((item) => item.end === caret)
    if (!token) {
        return
    }
    event.preventDefault()
    title.value = title.value.slice(0, token.start) + title.value.slice(token.end)
    void nextTick(() => {
        input.setSelectionRange(token.start, token.start)
    })
}

function focus(): void {
    inputRef.value?.focus()
}

function onFocusRequest(): void {
    focus()
}

onMounted(() => {
    refreshQuickAddSettings()
    window.addEventListener('caomei:focus-add', onFocusRequest)
})

onBeforeUnmount(() => {
    window.removeEventListener('caomei:focus-add', onFocusRequest)
})

defineExpose({ focus })
</script>

<style scoped lang="scss">
.add-task-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 4px 8px 4px 4px;
    border: 1px solid transparent;
    border-radius: var(--caomei-radius-md);
}

.add-task-row:focus-within {
    border-color: var(--caomei-color-control-border);
    background: var(--caomei-color-bg);
}

.add-task-row__plus {
    display: inline-flex;
    width: 36px;
    height: 36px;
    flex: 0 0 36px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--caomei-color-primary);
    color: var(--caomei-color-primary-foreground);
    cursor: pointer;
}

.add-task-row__plus:hover {
    filter: brightness(1.05);
}

.add-task-row__field {
    position: relative;
    min-width: 0;
    flex: 1;
}

.add-task-row__highlight {
    position: absolute;
    inset: 0;
    overflow: hidden;
    padding: 0;
    color: transparent;
    font: inherit;
    line-height: 36px;
    white-space: pre;
    pointer-events: none;
}

.add-task-row__token {
    border-radius: 4px;
}

.add-task-row__token--date,
.add-task-row__token--repeat {
    background: color-mix(in srgb, var(--caomei-color-primary) 22%, transparent);
}

.add-task-row__token--time {
    background: color-mix(in srgb, var(--caomei-color-info, #2563eb) 20%, transparent);
}

.add-task-row__token--tag {
    background: color-mix(in srgb, var(--caomei-color-success, #16a34a) 20%, transparent);
}

.add-task-row__token--important {
    background: color-mix(in srgb, var(--caomei-color-warning, #d97706) 24%, transparent);
}

.add-task-row__input {
    width: 100%;
    min-width: 0;
    min-height: 36px;
    flex: 1;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--caomei-color-text);
    font: inherit;
    outline: none;
}

.add-task-row__input::placeholder {
    color: var(--caomei-color-text-muted);
}

.add-task-row__preview {
    width: 100%;
    margin: 0;
    padding-left: 48px;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.add-task-row__error {
    width: 100%;
    margin: 0;
    padding-left: 48px;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

@media (width <= 1023px) {
    .add-task-row__plus {
        width: 44px;
        height: 44px;
        flex-basis: 44px;
    }

    .add-task-row__highlight {
        line-height: 44px;
    }

    .add-task-row__input {
        min-height: 44px;
    }
}

@media (width <= 767px) {
    .add-task-row {
        padding-left: 8px;
    }

    /* 移动端完整新建入口由 FAB 承担，避免与行内圆形加号重复。 */
    .add-task-row__plus {
        display: none;
    }
}
</style>
