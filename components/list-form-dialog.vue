<template>
    <!-- 也用于移动端导航抽屉（内容层 1001）：显式抬到 1003/1002 -->
    <CaomeiDialog
        :open="open"
        :title="list ? t('lists.editTitle') : t('lists.newTitle')"
        :z-index="1003"
        size="sm"
        @update:open="close"
    >
        <form class="list-form" @submit.prevent="submit">
            <label class="list-form__field">
                <span>{{ t('lists.name') }}</span>
                <CaomeiInput
                    v-model="name"
                    maxlength="120"
                    :placeholder="t('lists.namePlaceholder')"
                    autofocus
                />
            </label>

            <label class="list-form__field">
                <span>{{ t('lists.icon') }}</span>
                <CaomeiInput
                    v-model="icon"
                    maxlength="8"
                    :placeholder="t('lists.iconPlaceholder')"
                />
            </label>

            <label class="list-form__field">
                <span>{{ t('lists.group') }}</span>
                <CaomeiSelect
                    v-model="groupId"
                    :options="groupOptions"
                />
            </label>

            <p
                v-if="error"
                class="list-form__error"
                role="alert"
            >
                {{ error }}
            </p>
        </form>

        <template #footer>
            <div class="list-form__actions">
                <CaomeiButton variant="ghost" @click="close(false)">
                    {{ t('common.cancel') }}
                </CaomeiButton>
                <CaomeiButton
                    variant="primary"
                    :loading="saving"
                    @click="submit"
                >
                    {{ t('common.save') }}
                </CaomeiButton>
            </div>
        </template>
    </CaomeiDialog>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { TodoListGroup, TodoListSummary } from '~~/shared/types/lists'

const props = defineProps<{
    open: boolean
    list?: TodoListSummary | null
    groups: TodoListGroup[]
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
    saved: [list: TodoListSummary]
}>()

const { createList, updateList } = useLists()

const name = ref('')
const icon = ref('')
const color = ref<string | null>(null)
const groupId = ref('none')
const colorPresets = ['#ef4444', '#f59e0b', '#22c55e', '#2563eb', '#a855f7', '#64748b']
const saving = ref(false)
const error = ref('')

const groupOptions = computed(() => [
    { label: t('lists.none'), value: 'none' },
    ...props.groups.map((group) => ({ label: group.name, value: group.id })),
])

watch(() => props.open, (open) => {
    if (!open) {
        return
    }
    name.value = props.list?.name ?? ''
    icon.value = props.list?.icon ?? ''
    color.value = props.list?.color ?? null
    groupId.value = props.list?.groupId ?? 'none'
    error.value = ''
})

function close(value = false): void {
    emit('update:open', value)
}

async function submit(): Promise<void> {
    if (saving.value) {
        return
    }
    const trimmed = name.value.trim()
    if (!trimmed) {
        error.value = t('lists.nameRequired')
        return
    }
    saving.value = true
    error.value = ''
    const payload = {
        name: trimmed,
        icon: icon.value.trim() || null,
        color: color.value,
        groupId: groupId.value === 'none' ? null : groupId.value,
    }
    try {
        const saved = props.list
            ? await updateList(props.list.id, payload)
            : await createList(payload)
        emit('saved', saved)
        close(false)
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    } finally {
        saving.value = false
    }
}
</script>

<style scoped lang="scss">
.list-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.list-form__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 500;
}

.list-form__colors {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.list-form__color {
    display: inline-flex;
    width: 36px;
    height: 36px;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 2px solid var(--caomei-color-control-border);
    border-radius: 50%;
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 14px;
}

.list-form__color--active {
    border-color: var(--caomei-color-text);
    box-shadow: 0 0 0 2px var(--caomei-color-bg), 0 0 0 4px var(--caomei-color-primary);
}

.list-form__error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.list-form__actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}
</style>
