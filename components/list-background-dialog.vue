<template>
    <CaomeiDialog
        :open="open"
        :title="t('background.title')"
        size="md"
        @update:open="emit('update:open', $event)"
    >
        <p class="background-dialog__hint">
            {{ t('background.desc') }}
        </p>

        <div class="background-dialog__grid">
            <button
                v-for="preset in presets"
                :key="preset.key"
                type="button"
                class="background-swatch"
                :class="{'background-swatch--selected': current === preset.key}"
                :aria-pressed="current === preset.key"
                :aria-label="t(preset.labelKey)"
                :disabled="busy"
                @click="applyPreset(preset.key)"
            >
                <img
                    :src="preset.url"
                    alt=""
                    loading="lazy"
                >
                <span>{{ t(preset.labelKey) }}</span>
            </button>
        </div>

        <div class="background-dialog__current">
            <img
                v-if="currentUrl"
                :src="currentUrl"
                alt=""
                class="background-dialog__preview"
            >
            <span class="background-dialog__current-text">
                {{ current ? t('background.current') : t('background.none') }}
            </span>
        </div>

        <CaomeiFileUpload
            ref="uploadRef"
            :multiple="false"
            accept="image/jpeg,image/png,image/webp"
            :max-file-size="5 * 1024 * 1024"
            :choose-label="t('background.choose')"
            :disabled="busy"
            @select="onSelect"
        />
        <p class="background-dialog__hint">
            {{ t('background.uploadHint') }}
        </p>
        <p
            v-if="error"
            class="background-dialog__error"
            role="alert"
        >
            {{ error }}
        </p>

        <template #footer>
            <div class="background-dialog__actions">
                <CaomeiButton
                    variant="ghost"
                    :disabled="busy || !current"
                    @click="clearBackground"
                >
                    {{ t('background.clear') }}
                </CaomeiButton>
                <CaomeiButton
                    variant="primary"
                    :disabled="busy"
                    @click="emit('update:open', false)"
                >
                    {{ t('common.close') }}
                </CaomeiButton>
            </div>
        </template>
    </CaomeiDialog>
</template>

<script setup lang="ts">
import type { TodoListSummary } from '~~/shared/types/lists'
import {
    LIST_BACKGROUND_PRESETS,
    listBackgroundUrl,
} from '~~/shared/utils/list-background'

const { t } = useI18n({ useScope: 'global' })
const props = defineProps<{
    open: boolean
    list: TodoListSummary | null
}>()

const emit = defineEmits<{
    'update:open': [open: boolean]
    changed: [backgroundKey: string | null]
}>()

const requestFetch = useRequestFetch()
const presets = LIST_BACKGROUND_PRESETS
const current = ref<string | null>(null)
const cacheBust = ref(0)
const busy = ref(false)
const error = ref('')
const uploadRef = ref<{ clear: () => void } | null>(null)
let lastSelectedFile: File | null = null

const currentUrl = computed(() => props.list
    ? listBackgroundUrl(current.value, props.list.id, cacheBust.value + props.list.version)
    : null)

watch(() => [props.open, props.list?.id, props.list?.backgroundKey], () => {
    current.value = props.list?.backgroundKey ?? null
}, { immediate: true })

async function savePatch(body: { key: string | null }): Promise<void> {
    if (!props.list || busy.value) {
        return
    }
    busy.value = true
    error.value = ''
    try {
        const result = await requestFetch<{ backgroundKey: string | null }>(`/api/lists/${props.list.id}/background`, {
            method: 'PUT',
            body,
        })
        current.value = result.backgroundKey
        cacheBust.value += 1
        emit('changed', result.backgroundKey)
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    } finally {
        busy.value = false
    }
}

async function applyPreset(key: string): Promise<void> {
    await savePatch({ key })
}

async function clearBackground(): Promise<void> {
    await savePatch({ key: null })
}

async function onSelect(payload: { files: File[] }): Promise<void> {
    const file = payload.files[0]
    // 组件在“全部文件被拒”时会以未变化的列表再次触发 select，跳过同一文件避免重传。
    if (!file || !props.list || busy.value || file === lastSelectedFile) {
        return
    }
    lastSelectedFile = file
    busy.value = true
    error.value = ''
    const form = new FormData()
    form.append('file', file)
    try {
        const result = await requestFetch<{ backgroundKey: string }>(`/api/lists/${props.list.id}/background`, {
            method: 'POST',
            body: form,
        })
        current.value = result.backgroundKey
        cacheBust.value += 1
        emit('changed', result.backgroundKey)
    } catch (cause) {
        error.value = apiErrorMessage(cause)
    } finally {
        busy.value = false
        lastSelectedFile = null
        uploadRef.value?.clear()
    }
}
</script>

<style scoped lang="scss">
.background-dialog__hint {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.background-dialog__grid {
    display: grid;
    gap: 10px;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
}

.background-swatch {
    display: flex;
    overflow: hidden;
    flex-direction: column;
    padding: 0;
    border: 2px solid transparent;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
    cursor: pointer;
    font: inherit;
    font-size: 12px;
    gap: 4px;
    text-align: center;
}

.background-swatch img {
    width: 100%;
    height: 56px;
    object-fit: cover;
}

.background-swatch span {
    padding: 0 4px 6px;
}

.background-swatch--selected {
    border-color: var(--caomei-color-primary);
}

.background-swatch:disabled {
    opacity: 0.6;
    cursor: not-allowed;
}

.background-dialog__current {
    display: flex;
    align-items: center;
    gap: 10px;
}

.background-dialog__preview {
    width: 96px;
    height: 40px;
    border-radius: var(--caomei-radius-sm);
    object-fit: cover;
}

.background-dialog__current-text {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.background-dialog__error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.background-dialog__actions {
    display: flex;
    justify-content: space-between;
    gap: 12px;
}
</style>
