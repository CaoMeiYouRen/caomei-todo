<template>
    <CaomeiDialog
        :open="open"
        :title="group ? t('lists.groupRenameTitle') : t('lists.groupNewTitle')"
        size="sm"
        @update:open="close"
    >
        <form class="group-form" @submit.prevent="submit">
            <label class="group-form__field">
                <span>{{ t('lists.groupName') }}</span>
                <CaomeiInput
                    v-model="name"
                    maxlength="120"
                    :placeholder="t('lists.groupNamePlaceholder')"
                    autofocus
                />
            </label>
            <p
                v-if="error"
                class="group-form__error"
                role="alert"
            >
                {{ error }}
            </p>
        </form>

        <template #footer>
            <div class="group-form__actions">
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
import type { TodoListGroup } from '~~/shared/types/lists'

const props = defineProps<{
    open: boolean
    group?: TodoListGroup | null
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
    saved: [group: TodoListGroup]
}>()

const { createGroup, updateGroup } = useLists()

const name = ref('')
const saving = ref(false)
const error = ref('')

watch(() => props.open, (open) => {
    if (!open) {
        return
    }
    name.value = props.group?.name ?? ''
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
        error.value = t('lists.groupNameRequired')
        return
    }
    saving.value = true
    error.value = ''
    try {
        const saved = props.group
            ? await updateGroup(props.group.id, { name: trimmed })
            : await createGroup({ name: trimmed })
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
.group-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.group-form__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 500;
}

.group-form__error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 14px;
}

.group-form__actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}
</style>
