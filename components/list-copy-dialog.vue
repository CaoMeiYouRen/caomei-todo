<template>
    <CaomeiDialog
        :open="open"
        :title="t('tasks.copyListTitle')"
        size="sm"
        @update:open="emit('update:open', $event)"
    >
        <p class="copy-dialog__desc">
            {{ t('tasks.copyListDesc') }}
        </p>
        <label class="copy-dialog__field">
            <span>{{ t('tasks.copyListName') }}</span>
            <CaomeiInput
                v-model="name"
                :maxlength="120"
                :aria-label="t('tasks.copyListName')"
            />
        </label>
        <p
            v-if="error"
            class="copy-dialog__error"
            role="alert"
        >
            {{ error }}
        </p>
        <template #footer>
            <div class="copy-dialog__actions">
                <CaomeiButton
                    variant="ghost"
                    :disabled="copying"
                    @click="emit('update:open', false)"
                >
                    {{ t('common.cancel') }}
                </CaomeiButton>
                <CaomeiButton
                    variant="primary"
                    :loading="copying"
                    :disabled="!name.trim()"
                    @click="copy"
                >
                    {{ t('tasks.copyListAction') }}
                </CaomeiButton>
            </div>
        </template>
    </CaomeiDialog>
</template>

<script setup lang="ts">
import type { TodoListSummary } from '~~/shared/types/lists'

const { t } = useI18n({ useScope: 'global' })
const props = defineProps<{
    open: boolean
    list: TodoListSummary | null
}>()

const emit = defineEmits<{
    'update:open': [open: boolean]
    copied: [listId: string]
}>()

const requestFetch = useRequestFetch()
const name = ref('')
const copying = ref(false)
const error = ref('')

watch(() => [props.open, props.list?.id, props.list?.name], () => {
    if (props.open && props.list) {
        // 源名接近上限时预填也要截断，避免默认提交被 120 字校验拒绝。
        name.value = t('tasks.copyName', { name: props.list.name }).slice(0, 120)
        error.value = ''
    }
}, { immediate: true })

async function copy(): Promise<void> {
    const target = props.list
    const value = name.value.trim()
    if (!target || !value || copying.value) {
        return
    }
    copying.value = true
    error.value = ''
    try {
        const result = await requestFetch<{ list: { id: string } }>(`/api/lists/${target.id}/copy`, {
            method: 'POST',
            body: { name: value },
        })
        emit('update:open', false)
        emit('copied', result.list.id)
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    } finally {
        copying.value = false
    }
}
</script>

<style scoped lang="scss">
.copy-dialog__desc {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    line-height: 1.5;
}

.copy-dialog__field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
}

.copy-dialog__error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.copy-dialog__actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
}
</style>
