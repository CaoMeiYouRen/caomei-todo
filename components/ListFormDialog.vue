<template>
    <CaomeiDialog
        :open="open"
        :title="list ? '编辑列表' : '新建列表'"
        size="sm"
        @update:open="close"
    >
        <form class="list-form" @submit.prevent="submit">
            <label class="list-form__field">
                <span>名称</span>
                <CaomeiInput
                    v-model="name"
                    maxlength="120"
                    placeholder="例如：工作"
                    autofocus
                />
            </label>

            <label class="list-form__field">
                <span>图标</span>
                <CaomeiInput
                    v-model="icon"
                    maxlength="8"
                    placeholder="可选，例如 📋"
                />
            </label>

            <label class="list-form__field">
                <span>分组</span>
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
                    取消
                </CaomeiButton>
                <CaomeiButton
                    variant="primary"
                    :loading="saving"
                    @click="submit"
                >
                    保存
                </CaomeiButton>
            </div>
        </template>
    </CaomeiDialog>
</template>

<script setup lang="ts">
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
const groupId = ref('none')
const saving = ref(false)
const error = ref('')

const groupOptions = computed(() => [
    { label: '未分组', value: 'none' },
    ...props.groups.map((group) => ({ label: group.name, value: group.id })),
])

watch(() => props.open, (open) => {
    if (!open) {
        return
    }
    name.value = props.list?.name ?? ''
    icon.value = props.list?.icon ?? ''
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
        error.value = '列表名称不能为空'
        return
    }
    saving.value = true
    error.value = ''
    const payload = {
        name: trimmed,
        icon: icon.value.trim() || null,
        groupId: groupId.value === 'none' ? null : groupId.value,
    }
    try {
        const saved = props.list
            ? await updateList(props.list.id, payload)
            : await createList(payload)
        emit('saved', saved)
        close(false)
    } catch (cause) {
        error.value = listErrorMessage(cause)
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
