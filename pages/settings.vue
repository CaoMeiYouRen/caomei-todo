<template>
    <div class="settings-page">
        <header class="settings-page__header">
            <h1>{{ t('settings.title') }}</h1>
            <p>{{ t('settings.subtitle') }}</p>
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
            <CaomeiCheckbox
                v-model="replaceExisting"
                class="settings-check"
                text="替换现有数据"
            />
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

        <section class="settings-card" aria-label="导入 ICS">
            <h2>导入 ICS</h2>
            <p>
                支持自家导出与常见 VTODO；VALARM 只提示不导入。先预览冲突，再选择目标列表与处理策略。
            </p>
            <CaomeiFileUpload
                ref="icsUploadRef"
                v-model="icsFiles"
                accept="text/calendar,.ics"
                :multiple="false"
                :max-file-size="5 * 1024 * 1024"
                mode="advanced"
                choose-label="选择或拖入 ICS 文件"
                @select="onIcsSelect"
                @remove="onIcsRemove"
                @clear="clearIcs"
            />
            <div v-if="icsPreview" class="settings-ics">
                <p class="settings-ics__summary">
                    共 {{ icsPreview.tasks.length }} 条：新增 {{ icsPreview.newCount }}，冲突 {{ icsPreview.conflicts }}。
                </p>
                <ul v-if="icsPreview.tasks.length" class="settings-ics__list">
                    <li
                        v-for="(item, itemIndex) in icsPreview.tasks.slice(0, 30)"
                        :key="`${item.uid}-${itemIndex}`"
                        class="settings-ics__item"
                    >
                        <span class="settings-ics__title">{{ item.title }}</span>
                        <span class="settings-ics__meta">
                            {{ item.status }}<template v-if="item.allDay"> · 全天</template>
                            <template v-if="item.tagNames.length"> · {{ item.tagNames.join(' / ') }}</template>
                            <template v-if="item.hasAlarm"> · 提醒未导入</template>
                        </span>
                        <span v-if="item.conflictTitle" class="settings-ics__conflict">
                            冲突：{{ item.conflictTitle }}
                        </span>
                        <span v-if="item.duplicateInFile" class="settings-ics__conflict">
                            文件内重复 UID，将跳过
                        </span>
                    </li>
                </ul>
                <p v-if="icsPreview.tasks.length > 30" class="settings-ics__meta">
                    仅显示前 30 条。
                </p>
                <ul v-if="icsPreview.issues.length" class="settings-ics__issues">
                    <li v-for="issue in icsPreview.issues.slice(0, 10)" :key="`${issue.line}-${issue.message}`">
                        第 {{ issue.line }} 行：{{ issue.message }}
                    </li>
                </ul>
                <label class="settings-field">
                    <span>目标列表</span>
                    <CaomeiSelect
                        v-model="icsListId"
                        :options="listOptions"
                        aria-label="ICS 导入目标列表"
                    />
                </label>
                <label class="settings-field">
                    <span>UID 冲突</span>
                    <CaomeiSelect
                        v-model="icsStrategy"
                        :options="icsStrategyOptions"
                        aria-label="ICS 冲突处理策略"
                    />
                </label>
                <div class="settings-actions">
                    <CaomeiButton
                        variant="primary"
                        :loading="icsImporting"
                        :disabled="!icsListId || !icsPreview.tasks.length"
                        @click="importIcsFile"
                    >
                        开始导入 ICS
                    </CaomeiButton>
                </div>
            </div>
            <p
                v-if="icsError"
                class="settings-error"
                role="alert"
            >
                {{ icsError }}
            </p>
            <p
                v-if="icsResult"
                class="settings-success"
                role="status"
            >
                导入完成：新增 {{ icsResult.created }}，更新 {{ icsResult.updated }}，跳过 {{ icsResult.skipped }}，新建标签 {{ icsResult.tagsCreated }}。
            </p>
        </section>

        <section class="settings-card" aria-label="加入共享列表">
            <h2>加入共享列表</h2>
            <p>输入邀请码即可加入他人共享的列表；邀请码一次性使用，过期或已撤销会提示失败。</p>
            <div class="settings-actions settings-invite">
                <CaomeiInput
                    v-model="inviteCode"
                    placeholder="邀请码"
                    aria-label="邀请码"
                />
                <CaomeiButton
                    variant="primary"
                    :loading="joining"
                    :disabled="!inviteCode.trim()"
                    @click="redeemInvite"
                >
                    加入
                </CaomeiButton>
            </div>
            <p
                v-if="inviteMessage"
                class="settings-invite__message"
                :class="{'settings-invite__message--error': inviteError}"
                role="status"
            >
                {{ inviteMessage }}
            </p>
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
            <label class="settings-switch">
                <CaomeiSwitch
                    :model-value="shareNotifyEnabled"
                    :disabled="shareNotifySaving"
                    @update:model-value="setShareNotifyEnabled"
                />
                <span>共享列表变更通知（5 分钟聚合，不含任务正文）</span>
            </label>
            <p class="settings-hint">
                他人创建、完成或删除共享任务时，经现有推送通道提醒相关成员；可随时关闭。
            </p>
        </section>

        <section class="settings-card" aria-label="任务输入">
            <h2>快速添加</h2>
            <p>开启后会高亮并识别标题里的日期、时间与重复；关闭后按原始标题保存。</p>
            <label v-if="quickAddState.ready" class="settings-switch">
                <CaomeiSwitch
                    :model-value="quickAddEnabled"
                    @update:model-value="setQuickAddEnabled"
                />
                <span>智能识别日期与重复</span>
            </label>
            <p v-else class="settings-hint">
                正在读取本机设置…
            </p>
        </section>

        <section class="settings-card" aria-label="外观">
            <h2>{{ t('settings.appearance') }}</h2>
            <p>主题会立即生效，并保存在当前浏览器。</p>
            <label class="settings-field">
                <span>{{ t('settings.language') }}</span>
                <CaomeiSelect
                    :model-value="locale"
                    :options="languageOptions"
                    @update:model-value="changeLanguage"
                />
            </label>
            <p class="settings-hint">
                {{ t('settings.languageHint') }}
            </p>
            <label class="settings-field">
                <span>{{ t('settings.theme') }}</span>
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
import type { IcsImportPreview, IcsImportResult, IcsImportStrategy } from '~~/shared/types/ics-import'
import { currentTimeZone } from '~~/shared/utils/dates'

const { user, logout } = useAuth()
const { t, locale, setLocale } = useI18n({ useScope: 'global' })
const localeCookie = useCookie<string>('caomei-todo-locale', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const { mode, labels, setMode } = useAppTheme()
const { lists, refresh: refreshLists } = useLists()
const { refresh: refreshCounts } = useSmartListCounts()
const { refresh: refreshTags } = useTags()
const { state: quickAddState, refresh: refreshQuickAddSettings, setEnabled: setQuickAddEnabledRaw } = useQuickAddSettings()

const quickAddEnabled = computed(() => quickAddState.value.enabled)

function setQuickAddEnabled(value: boolean): void {
    setQuickAddEnabledRaw(value)
}

onMounted(() => {
    refreshQuickAddSettings()
    void loadShareNotifyPreference()
})

const themeOptions = [
    { label: labels.light, value: 'light' },
    { label: labels.dark, value: 'dark' },
    { label: labels.auto, value: 'auto' },
]
const languageOptions = [
    { label: '简体中文', value: 'zh-CN' },
    { label: 'English', value: 'en-US' },
]

async function changeLanguage(value: string | number | null | undefined): Promise<void> {
    const code = String(value ?? '')
    if (code !== 'zh-CN' && code !== 'en-US') {
        return
    }
    await setLocale(code)
    localeCookie.value = code
}

function changeTheme(value: string | number | null | undefined): void {
    if (value === 'light' || value === 'dark' || value === 'auto') {
        setMode(value)
    }
}

const shareNotifyEnabled = ref(true)
const shareNotifySaving = ref(false)

async function loadShareNotifyPreference(): Promise<void> {
    try {
        const result = await requestFetch<{ enabled: boolean }>('/api/settings/share-notifications')
        shareNotifyEnabled.value = result.enabled
    } catch {
        shareNotifyEnabled.value = true
    }
}

async function setShareNotifyEnabled(value: boolean | number): Promise<void> {
    const enabled = Boolean(value)
    shareNotifySaving.value = true
    shareNotifyEnabled.value = enabled
    try {
        await requestFetch('/api/settings/share-notifications', {
            method: 'PUT',
            body: { enabled },
        })
    } catch {
        shareNotifyEnabled.value = !enabled
    } finally {
        shareNotifySaving.value = false
    }
}

const inviteCode = ref('')
const joining = ref(false)
const inviteMessage = ref('')
const inviteError = ref(false)

async function redeemInvite(): Promise<void> {
    const code = inviteCode.value.trim()
    if (!code || joining.value) {
        return
    }
    joining.value = true
    inviteError.value = false
    inviteMessage.value = ''
    try {
        await requestFetch('/api/list-invites/redeem', { method: 'POST', body: { code } })
        inviteCode.value = ''
        inviteMessage.value = '已加入共享列表。'
        await Promise.all([refreshLists(), refreshCounts()])
    } catch (reason) {
        inviteError.value = true
        inviteMessage.value = (reason as { statusMessage?: string }).statusMessage ?? '邀请码无效或已失效。'
    } finally {
        joining.value = false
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

const icsFiles = ref<File[]>([])
const icsUploadRef = ref<{ clear: () => void } | null>(null)
const icsText = ref('')
const icsPreview = ref<IcsImportPreview | null>(null)
const icsListId = ref('')
const icsStrategy = ref<IcsImportStrategy>('update')
const icsImporting = ref(false)
const icsError = ref('')
const icsResult = ref<IcsImportResult | null>(null)

const listOptions = computed(() => lists.value.map((list) => ({ label: list.name, value: list.id })))
const icsStrategyOptions = [
    { label: '更新已有任务', value: 'update' },
    { label: '跳过已有任务', value: 'skip' },
    { label: '新建副本', value: 'create' },
]

watch(listOptions, (options) => {
    if (!icsListId.value && options[0]) {
        icsListId.value = options[0].value
    }
}, { immediate: true })

async function onIcsSelect(payload: { files: File[] }): Promise<void> {
    const file = payload.files[0]
    if (!file) {
        clearIcs()
        return
    }
    icsError.value = ''
    icsResult.value = null
    icsPreview.value = null
    try {
        icsText.value = await file.text()
        icsPreview.value = await requestFetch<IcsImportPreview>('/api/import/ics/preview', {
            method: 'POST',
            body: { text: icsText.value, tz: currentTimeZone() },
            timeout: 60_000,
        })
        if (!icsListId.value && listOptions.value[0]) {
            icsListId.value = listOptions.value[0].value
        }
    } catch (cause) {
        icsText.value = ''
        icsError.value = apiErrorMessage(cause)
        icsUploadRef.value?.clear()
    }
}

function onIcsRemove(payload: { files: File[] }): void {
    if (!payload.files.length) {
        clearIcs()
    }
}

function clearIcs(): void {
    icsFiles.value = []
    icsText.value = ''
    icsPreview.value = null
    icsError.value = ''
}

async function importIcsFile(): Promise<void> {
    if (!icsText.value || !icsListId.value || icsImporting.value) {
        return
    }
    icsImporting.value = true
    icsError.value = ''
    icsResult.value = null
    try {
        icsResult.value = await requestFetch<IcsImportResult>('/api/import/ics', {
            method: 'POST',
            body: {
                text: icsText.value,
                tz: currentTimeZone(),
                listId: icsListId.value,
                strategy: icsStrategy.value,
            },
            timeout: 60_000,
        })
        icsPreview.value = null
        icsText.value = ''
        icsUploadRef.value?.clear()
        await Promise.all([refreshLists(true), refreshCounts(), refreshTags(true)])
    } catch (cause) {
        icsError.value = apiErrorMessage(cause)
    } finally {
        icsImporting.value = false
    }
}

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
    padding: 0 16px;
    font-size: 14px;
}

.settings-invite {
    align-items: center;
}

.settings-invite :deep(.caomei-input) {
    min-width: 220px;
    flex: 1 1 220px;
}

.settings-invite__message {
    margin: 8px 0 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.settings-invite__message--error {
    color: var(--caomei-color-danger);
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
    min-height: 36px;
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

.settings-switch {
    display: inline-flex;
    min-height: 36px;
    align-items: center;
    gap: 10px;
    color: var(--caomei-color-text);
    font-size: 14px;
}

.settings-check {
    display: inline-flex;
    min-height: 36px;
    align-items: center;
    gap: 8px;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.settings-error {
    color: var(--caomei-color-danger) !important;
}

.settings-success {
    color: var(--caomei-color-success) !important;
}

.settings-ics {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.settings-ics__summary,
.settings-ics__meta {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.settings-ics__list,
.settings-ics__issues {
    display: flex;
    max-height: 280px;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 8px;
    overflow-y: auto;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
    list-style: none;
}

.settings-ics__item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--caomei-color-border);
    font-size: 14px;
}

.settings-ics__item:last-child {
    padding-bottom: 0;
    border-bottom: 0;
}

.settings-ics__title {
    overflow-wrap: anywhere;
}

.settings-ics__conflict {
    color: var(--caomei-color-danger);
    font-size: 12px;
}

.settings-ics__issues {
    color: var(--caomei-color-danger);
    font-size: 12px;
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

    .settings-actions :deep(.caomei-button),
    .settings-link,
    .settings-switch,
    .settings-check {
        min-height: 44px;
    }
}
</style>
