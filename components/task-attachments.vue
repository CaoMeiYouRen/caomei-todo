<template>
    <section class="attachments" aria-labelledby="attachments-title">
        <div class="attachments__head">
            <h3 id="attachments-title" class="attachments__title">
                {{ t('attachments.title') }}
            </h3>
            <label v-if="!readonly" class="attachments__upload">
                <span>{{ t('attachments.add') }}</span>
                <input
                    ref="uploadInput"
                    type="file"
                    class="attachments__input"
                    accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,text/plain,text/markdown,application/zip,.docx,.xlsx,.pptx"
                    :disabled="uploading"
                    @change="onFileSelected"
                >
            </label>
        </div>
        <p v-if="!readonly" class="attachments__hint">
            {{ t('attachments.hint') }}
        </p>

        <div
            v-if="uploading"
            class="attachments__progress"
            role="status"
        >
            {{ t('attachments.uploading', {percent: Math.round(progress)}) }}
        </div>
        <p
            v-if="error"
            class="attachments__error"
            role="alert"
        >
            {{ error }}
        </p>
        <p v-if="loading && attachments.length === 0" class="attachments__hint">
            {{ t('attachments.loading') }}
        </p>
        <p v-else-if="attachments.length === 0" class="attachments__hint">
            {{ t('attachments.empty') }}
        </p>

        <ul v-else class="attachments__list">
            <li
                v-for="item in attachments"
                :key="item.id"
                class="attachments__item"
            >
                <button
                    v-if="thumbs[item.id]"
                    type="button"
                    class="attachments__thumb"
                    :aria-label="t('attachments.preview', {name: item.filename})"
                    @click="openPreview(item)"
                >
                    <img
                        :src="thumbs[item.id]"
                        alt=""
                        @error="onThumbError(item.id)"
                    >
                </button>
                <span
                    v-else
                    class="attachments__file-icon"
                    aria-hidden="true"
                >📎</span>
                <div class="attachments__meta">
                    <span class="attachments__filename">{{ item.filename }}</span>
                    <span class="attachments__size">{{ formatSize(item.size) }}</span>
                </div>
                <div class="attachments__actions">
                    <a
                        class="attachments__action"
                        :href="`/api/tasks/${taskId}/attachments/${item.id}`"
                        :download="item.filename"
                        :aria-label="t('attachments.downloadAria', {name: item.filename})"
                    >
                        {{ t('attachments.download') }}
                    </a>
                    <button
                        v-if="!readonly"
                        type="button"
                        class="attachments__action attachments__action--danger"
                        :aria-label="t('attachments.deleteAria', {name: item.filename})"
                        @click="openDelete(item)"
                    >
                        {{ t('attachments.delete') }}
                    </button>
                </div>
            </li>
        </ul>

        <!-- 任务详情抽屉内容层为 1001：弹窗需抬到 1003/1002，避免遮罩被抽屉压住 -->
        <CaomeiDialog
            :open="Boolean(preview)"
            :title="t('attachments.previewTitle')"
            :z-index="1003"
            size="md"
            @update:open="closePreview"
        >
            <img
                v-if="preview"
                class="attachments__preview"
                :src="preview.url"
                :alt="preview.filename"
            >
        </CaomeiDialog>

        <CaomeiDialog
            :open="Boolean(deleteTarget)"
            :title="t('attachments.deleteTitle')"
            :z-index="1003"
            size="sm"
            @update:open="closeDelete"
        >
            <p>{{ t('attachments.deleteConfirm', {name: deleteTarget?.filename ?? ''}) }}</p>
            <p
                v-if="deleteError"
                class="attachments__error"
                role="alert"
            >
                {{ deleteError }}
            </p>
            <template #footer>
                <div class="attachments__dialog-actions">
                    <CaomeiButton variant="ghost" @click="closeDelete">
                        {{ t('common.cancel') }}
                    </CaomeiButton>
                    <CaomeiButton
                        tone="danger"
                        :loading="deleting"
                        @click="confirmDelete"
                    >
                        {{ t('attachments.delete') }}
                    </CaomeiButton>
                </div>
            </template>
        </CaomeiDialog>
    </section>
</template>

<script setup lang="ts">
const { t, n } = useI18n({ useScope: 'global' })
import type { AttachmentDto } from '~~/shared/types/attachments'

const props = defineProps<{
    taskId: string
    readonly?: boolean
}>()

const attachments = ref<AttachmentDto[]>([])
const loading = ref(false)
const uploading = ref(false)
const progress = ref(0)
const error = ref('')
const deleteTarget = ref<AttachmentDto | null>(null)
const deleting = ref(false)
const deleteError = ref('')
const preview = ref<{ url: string, filename: string } | null>(null)
const thumbs = ref<Record<string, string>>({})
const objectUrls = new Set<string>()
let activeRequest: XMLHttpRequest | null = null
const uploadInput = ref<HTMLInputElement | null>(null)

function formatSize(size: number): string {
    if (size < 1024) {
        return `${n(size, 'decimal')} B`
    }
    if (size < 1024 * 1024) {
        return `${n(size / 1024, 'decimal')} KB`
    }
    return `${n(size / 1024 / 1024, 'decimal')} MB`
}

function releaseUrls(): void {
    for (const url of objectUrls) {
        URL.revokeObjectURL(url)
    }
    objectUrls.clear()
    thumbs.value = {}
}

async function loadThumbs(items: AttachmentDto[]): Promise<void> {
    releaseUrls()
    for (const item of items) {
        if (!item.mime.startsWith('image/')) {
            continue
        }
        try {
            const blob = await $fetch<Blob>(`/api/tasks/${props.taskId}/attachments/${item.id}`, { responseType: 'blob' })
            const url = URL.createObjectURL(blob)
            objectUrls.add(url)
            thumbs.value[item.id] = url
        } catch {
            // 缩略图失败不影响附件列表。
        }
    }
}

async function load(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
        attachments.value = await $fetch<AttachmentDto[]>(`/api/tasks/${props.taskId}/attachments`)
        await loadThumbs(attachments.value)
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? t('attachments.loadFailed')
    } finally {
        loading.value = false
    }
}

function onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) {
        return
    }
    if (file.size > 20 * 1024 * 1024) {
        error.value = t('attachments.tooLarge')
        return
    }
    void upload(file)
}

function upload(file: File): Promise<void> {
    return new Promise((resolve) => {
        uploading.value = true
        progress.value = 0
        error.value = ''
        const form = new FormData()
        form.append('file', file)
        const request = new XMLHttpRequest()
        activeRequest = request
        request.open('POST', `/api/tasks/${props.taskId}/attachments`)
        request.timeout = 120_000
        request.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
                progress.value = (event.loaded / event.total) * 100
            }
        })
        request.addEventListener('load', () => {
            activeRequest = null
            uploading.value = false
            if (request.status >= 200 && request.status < 300) {
                void load().then(resolve)
                return
            }
            try {
                const body = JSON.parse(request.responseText) as { statusMessage?: string, message?: string }
                error.value = body.statusMessage ?? body.message ?? t('attachments.uploadFailed')
            } catch {
                error.value = t('attachments.uploadFailed')
            }
            resolve()
        })
        request.addEventListener('error', () => {
            activeRequest = null
            uploading.value = false
            error.value = t('attachments.networkFailed')
            resolve()
        })
        request.addEventListener('timeout', () => {
            activeRequest = null
            uploading.value = false
            error.value = t('attachments.timeout')
            resolve()
        })
        request.addEventListener('abort', () => {
            activeRequest = null
            uploading.value = false
            resolve()
        })
        request.send(form)
    })
}

function openDelete(item: AttachmentDto): void {
    deleteError.value = ''
    deleteTarget.value = item
}

function closeDelete(): void {
    deleteTarget.value = null
    deleteError.value = ''
}

async function confirmDelete(): Promise<void> {
    const target = deleteTarget.value
    if (!target || deleting.value) {
        return
    }
    deleting.value = true
    deleteError.value = ''
    try {
        await $fetch(`/api/tasks/${props.taskId}/attachments/${target.id}`, { method: 'DELETE' })
        deleteTarget.value = null
        await load()
        uploadInput.value?.focus()
    } catch (reason) {
        deleteError.value = (reason as { statusMessage?: string }).statusMessage ?? t('attachments.deleteFailed')
    } finally {
        deleting.value = false
    }
}

function onThumbError(id: string): void {
    const url = thumbs.value[id]
    if (url) {
        URL.revokeObjectURL(url)
        objectUrls.delete(url)
    }
    delete thumbs.value[id]
}

function openPreview(item: AttachmentDto): void {
    const url = thumbs.value[item.id]
    if (url) {
        preview.value = { url, filename: item.filename }
    }
}

function closePreview(): void {
    preview.value = null
}

watch(() => props.taskId, () => {
    activeRequest?.abort()
    void load()
}, { immediate: true })

onBeforeUnmount(() => {
    activeRequest?.abort()
    releaseUrls()
})
</script>

<style scoped lang="scss">
.attachments {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 0;
    border-top: 1px solid var(--caomei-color-border);
}

.attachments__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.attachments__title {
    margin: 0;
    font-size: 15px;
    line-height: 1.4;
}

.attachments__upload {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    color: var(--caomei-color-text);
    cursor: pointer;
    font-size: 13px;
}

.attachments__upload:focus-within {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 2px;
}

.attachments__input {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
}

.attachments__hint {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
    line-height: 18px;
}

.attachments__progress {
    color: var(--caomei-color-primary);
    font-size: 12px;
}

.attachments__error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 12px;
}

.attachments__list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.attachments__item {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 6px 8px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
}

.attachments__thumb {
    flex: 0 0 auto;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    border-radius: var(--caomei-radius-sm);
    background: var(--caomei-color-bg-elevated);
    cursor: zoom-in;
    overflow: hidden;
}

.attachments__thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.attachments__file-icon {
    flex: 0 0 auto;
    width: 40px;
    text-align: center;
    font-size: 22px;
}

.attachments__meta {
    display: flex;
    min-width: 0;
    flex: 1 1 auto;
    flex-direction: column;
}

.attachments__filename {
    overflow: hidden;
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.attachments__size {
    color: var(--caomei-color-text-muted);
    font-size: 11px;
}

.attachments__actions {
    display: flex;
    flex: 0 0 auto;
    gap: 4px;
}

.attachments__action {
    padding: 4px 6px;
    border: 0;
    border-radius: var(--caomei-radius-sm);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 12px;
    text-decoration: none;
}

.attachments__action:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
}

.attachments__action--danger:hover {
    color: var(--caomei-color-danger);
}

.attachments__preview {
    display: block;
    max-width: 100%;
    max-height: 70vh;
    margin: 0 auto;
    object-fit: contain;
}

.attachments__dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}

@media (width <= 480px) {
    .attachments__upload {
        min-height: 44px;
    }

    .attachments__item {
        flex-wrap: wrap;
    }

    .attachments__actions {
        width: 100%;
        justify-content: flex-end;
    }
}
</style>
