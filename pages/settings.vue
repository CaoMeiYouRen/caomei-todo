<template>
    <div class="settings-page">
        <header class="settings-page__header">
            <h1>设置</h1>
            <p>数据导出、导入与账户信息。</p>
        </header>

        <section class="settings-card" aria-label="导出">
            <h2>导出</h2>
            <p>导出的 JSON 包含列表、分组、任务、步骤与标签；ICS 可作为只读日历副本。</p>
            <div class="settings-actions">
                <a
                    class="settings-link"
                    href="/api/export/json"
                    download
                >
                    导出 JSON
                </a>
                <a
                    class="settings-link"
                    href="/api/export/ics"
                    download
                >
                    导出 ICS
                </a>
            </div>
        </section>

        <section class="settings-card" aria-label="导入">
            <h2>导入 JSON</h2>
            <p>导入前建议先导出备份。选择“替换现有数据”会先删除当前账号的列表、任务与标签。</p>
            <CaomeiFileUpload
                ref="fileUploadRef"
                v-model="importFiles"
                accept="application/json,.json"
                :multiple="false"
                :max-file-size="20 * 1024 * 1024"
                mode="advanced"
                choose-label="选择或拖入 JSON 文件"
                @select="onFileSelect"
                @remove="onFileRemove"
                @clear="clearSelectedFile"
            />
            <label class="settings-check">
                <input v-model="replaceExisting" type="checkbox">
                <span>替换现有数据</span>
            </label>
            <p
                v-if="importError"
                class="settings-error"
                role="alert"
            >
                {{ importError }}
            </p>
            <p
                v-if="importResult"
                class="settings-success"
                role="status"
            >
                导入完成：{{ importResult.lists }} 个列表、{{ importResult.tasks }} 个任务、{{ importResult.tags }} 个标签。
            </p>
            <div class="settings-actions">
                <CaomeiButton
                    variant="primary"
                    :disabled="!importPackage"
                    :loading="importing"
                    @click="importJson"
                >
                    开始导入
                </CaomeiButton>
            </div>
        </section>

        <section class="settings-card" aria-label="快捷键">
            <h2>快捷键</h2>
            <dl class="settings-meta">
                <div><dt>Alt + N</dt><dd>聚焦当前页面的添加任务输入框</dd></div>
                <div><dt>Alt + M</dt><dd>打开我的一天</dd></div>
                <div><dt>Alt + L</dt><dd>打开列表管理</dd></div>
                <div><dt>Alt + S</dt><dd>打开搜索</dd></div>
                <div><dt>/</dt><dd>打开搜索（非输入状态）</dd></div>
            </dl>
            <p class="settings-hint">
                纯 PWA 不提供系统级全局热键；由用户把快速添加 URL 绑定到系统快捷键。
            </p>
        </section>

        <section class="settings-card" aria-label="通知">
            <h2>通知</h2>
            <SettingsNotifications />
        </section>

        <section class="settings-card" aria-label="外观">
            <h2>外观</h2>
            <p>主题会立即生效，并保存在当前浏览器。</p>
            <label class="settings-field">
                <span>主题</span>
                <CaomeiSelect
                    :model-value="mode"
                    :options="themeOptions"
                    aria-label="主题"
                    @update:model-value="changeTheme"
                />
            </label>
        </section>

        <section class="settings-card" aria-label="账户">
            <h2>账户</h2>
            <dl class="settings-meta">
                <div>
                    <dt>邮箱</dt>
                    <dd>{{ user?.email ?? '未登录' }}</dd>
                </div>
                <div>
                    <dt>名称</dt>
                    <dd>{{ user?.name ?? '—' }}</dd>
                </div>
            </dl>
            <div class="settings-actions">
                <CaomeiButton
                    variant="ghost"
                    tone="danger"
                    @click="logout"
                >
                    退出登录
                </CaomeiButton>
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import type { ExportPackage } from '~~/shared/validation/export'

useHead({ title: '设置 · caomei-todo' })

const { user, logout } = useAuth()
const { mode, labels, setMode } = useAppTheme()
const { lists, refresh: refreshLists } = useLists()
const { refresh: refreshCounts } = useSmartListCounts()
const { refresh: refreshTags } = useTags()

const themeOptions = [
    { label: labels.light, value: 'light' },
    { label: labels.dark, value: 'dark' },
    { label: labels.auto, value: 'auto' },
]

function changeTheme(value: string | number | null | undefined): void {
    if (value === 'light' || value === 'dark' || value === 'auto') {
        setMode(value)
    }
}

const importFiles = ref<File[]>([])
const importPackage = ref<ExportPackage | null>(null)
const fileUploadRef = ref<{ clear: () => void } | null>(null)
const replaceExisting = ref(false)
const importing = ref(false)
const importError = ref('')
const importResult = ref<{ lists: number, tasks: number, tags: number } | null>(null)
const requestFetch = useRequestFetch()

async function onFileSelect(payload: { files: File[] }): Promise<void> {
    const file = payload.files[0]
    if (!file) {
        importPackage.value = null
        return
    }
    importError.value = ''
    importResult.value = null
    try {
        importPackage.value = JSON.parse(await file.text()) as ExportPackage
    } catch {
        importPackage.value = null
        importError.value = '文件不是有效的 JSON'
        fileUploadRef.value?.clear()
    }
}

function onFileRemove(payload: { files: File[] }): void {
    if (!payload.files.length) {
        clearSelectedFile()
    }
}

function clearSelectedFile(): void {
    importFiles.value = []
    importPackage.value = null
    importError.value = ''
}

async function importJson(): Promise<void> {
    if (!importPackage.value || importing.value) {
        return
    }
    importing.value = true
    importError.value = ''
    importResult.value = null
    try {
        importResult.value = await requestFetch<{ lists: number, tasks: number, tags: number }>('/api/import/json', {
            method: 'POST',
            body: {
                package: importPackage.value,
                replace: replaceExisting.value,
            },
            timeout: 60_000,
        })
        await Promise.all([refreshLists(true), refreshCounts(), refreshTags(true)])
        importPackage.value = null
        fileUploadRef.value?.clear()
    } catch (cause) {
        importError.value = apiErrorMessage(cause)
    } finally {
        importing.value = false
    }
}
</script>

<style scoped lang="scss">
.settings-page {
    display: flex;
    width: 100%;
    max-width: 760px;
    flex-direction: column;
    gap: 16px;
    margin: 0 auto;
    padding: 24px;
}

.settings-page__header h1 {
    margin: 0 0 4px;
    font-size: 24px;
    line-height: 1.33;
}

.settings-page__header p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.settings-card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.settings-card h2 {
    margin: 0;
    font-size: 16px;
    line-height: 1.5;
}

.settings-card p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.settings-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.settings-actions :deep(.caomei-button) {
    min-height: 44px;
    padding: 0 16px;
    font-size: 14px;
}

.settings-field {
    display: flex;
    max-width: 280px;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 600;
}

.settings-link {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    padding: 0 16px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    font-size: 14px;
    text-decoration: none;
}

.settings-link:hover {
    background: var(--caomei-color-bg-elevated);
}

.settings-check {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    gap: 8px;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 14px;
}

.settings-check input {
    width: 18px;
    height: 18px;
}

.settings-error {
    color: var(--caomei-color-danger) !important;
}

.settings-success {
    color: var(--caomei-color-success) !important;
}

.settings-hint {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.settings-meta {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    font-size: 14px;
}

.settings-meta div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
}

.settings-meta dt {
    color: var(--caomei-color-text-muted);
}

.settings-meta dd {
    margin: 0;
}

.settings-page :deep(.settings-card p) {
    line-height: 1.5;
}

@media (width <= 767px) {
    .settings-page {
        padding: 8px 8px calc(88px + var(--caomei-safe-area-bottom));
    }

    .settings-page__header h1 {
        display: none;
    }
}
</style>
