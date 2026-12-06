<template>
    <form class="add-task-row" @submit.prevent="submit">
        <span class="add-task-row__plus" aria-hidden="true">＋</span>
        <input
            ref="inputRef"
            v-model="title"
            class="add-task-row__input"
            type="text"
            :placeholder="placeholder"
            :disabled="saving"
            maxlength="500"
            aria-label="新任务标题"
        >
        <CaomeiButton
            v-if="title.trim()"
            type="submit"
            size="sm"
            variant="primary"
            :loading="saving"
        >
            添加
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

const props = withDefaults(defineProps<{
    listId: string
    placeholder?: string
    defaults?: Partial<CreateTaskInput>
}>(), {
    placeholder: '添加任务，回车保存',
})

const emit = defineEmits<{
    created: [task: TaskDto]
}>()

const { create } = useTasks(() => props.listId)
const { refresh: refreshTags, create: createTag, findByName, assignToTask } = useTags()

const title = ref('')
const preview = computed(() => {
    if (!title.value.trim()) {
        return []
    }
    return describeQuickAdd(parseQuickAdd(title.value))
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
        const parsed = parseQuickAdd(value)
        let created = await create({
            ...props.defaults,
            title: parsed.title,
            importance: parsed.importance ?? props.defaults?.importance,
            dueAt: parsed.dueAt ?? props.defaults?.dueAt,
            dueTz: parsed.dueAt ? parsed.dueTz : props.defaults?.dueTz,
        })
        if (parsed.tagNames.length) {
            await refreshTags(true)
            const tagIds: string[] = []
            for (const name of parsed.tagNames) {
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

function focus(): void {
    inputRef.value?.focus()
}

function onFocusRequest(): void {
    focus()
}

onMounted(() => {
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
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    color: var(--caomei-color-primary);
    font-size: 20px;
    line-height: 1;
}

.add-task-row__input {
    min-width: 0;
    min-height: 44px;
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
</style>
