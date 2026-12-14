<template>
    <div class="settings-page">
        <header class="settings-page__header">
            <h1>{{ t('settings.title') }}</h1>
            <p>{{ t('settings.subtitle') }}</p>
        </header>

        <section class="settings-card" :aria-label="t('settings.general')">
            <h2>{{ t('settings.general') }}</h2>
            <p>{{ t('settings.generalDesc') }}</p>
            <div class="settings-switch">
                <CaomeiSwitch
                    :model-value="generalSettings.addToTop"
                    :label="t('settings.addToTop')"
                    :disabled="preferencesSaving"
                    @update:model-value="updateBooleanSetting('addToTop', $event)"
                />
                <span>{{ t('settings.addToTop') }}</span>
            </div>
            <p class="settings-hint">
                {{ t('settings.addToTopHint') }}
            </p>
            <div class="settings-switch">
                <CaomeiSwitch
                    :model-value="generalSettings.pinImportant"
                    :label="t('settings.pinImportant')"
                    :disabled="preferencesSaving"
                    @update:model-value="updateBooleanSetting('pinImportant', $event)"
                />
                <span>{{ t('settings.pinImportant') }}</span>
            </div>
            <p class="settings-hint">
                {{ t('settings.pinImportantHint') }}
            </p>
            <div class="settings-switch">
                <CaomeiSwitch
                    :model-value="generalSettings.confirmDelete"
                    :label="t('settings.confirmDelete')"
                    :disabled="preferencesSaving"
                    @update:model-value="updateBooleanSetting('confirmDelete', $event)"
                />
                <span>{{ t('settings.confirmDelete') }}</span>
            </div>
            <p class="settings-hint">
                {{ t('settings.confirmDeleteHint') }}
            </p>
            <div class="settings-switch">
                <CaomeiSwitch
                    :model-value="generalSettings.completionSound"
                    :label="t('settings.completionSound')"
                    :disabled="preferencesSaving"
                    @update:model-value="updateBooleanSetting('completionSound', $event)"
                />
                <span>{{ t('settings.completionSound') }}</span>
            </div>
            <div class="settings-switch">
                <CaomeiSwitch
                    :model-value="generalSettings.shortcutsEnabled"
                    :label="t('settings.shortcutsEnabled')"
                    :disabled="preferencesSaving"
                    @update:model-value="updateBooleanSetting('shortcutsEnabled', $event)"
                />
                <span>{{ t('settings.shortcutsEnabled') }}</span>
            </div>
            <p class="settings-hint">
                {{ t('settings.shortcutsEnabledHint') }}
            </p>
            <p v-if="!generalSettings.shortcutsEnabled" class="settings-hint">
                {{ t('settings.shortcutsOffHint') }}
            </p>
            <label class="settings-field">
                <span>{{ t('settings.weekStart') }}</span>
                <CaomeiSelect
                    :model-value="generalSettings.weekStartsOn"
                    :options="weekStartOptions"
                    @update:model-value="updateWeekStart"
                />
            </label>
            <p class="settings-hint">
                {{ t('settings.weekStartHint') }}
            </p>
            <p
                v-if="preferencesError"
                class="settings-error"
                role="alert"
            >
                {{ preferencesError }}
            </p>
        </section>

        <section class="settings-card" :aria-label="t('settings.export')">
            <h2>{{ t('settings.export') }}</h2>
            <p>{{ t('settings.exportDesc') }}</p>
            <div class="settings-actions">
                <a
                    class="settings-link"
                    href="/api/export/json"
                    download
                >
                    {{ t('settings.exportJson') }}
                </a>
                <a
                    class="settings-link"
                    href="/api/export/ics"
                    download
                >
                    {{ t('settings.exportIcs') }}
                </a>
            </div>
        </section>

        <section class="settings-card" :aria-label="t('settings.importJson')">
            <h2>{{ t('settings.importJson') }}</h2>
            <p>{{ t('settings.importJsonDesc') }}</p>
            <CaomeiFileUpload
                ref="fileUploadRef"
                v-model="importFiles"
                accept="application/json,.json"
                :multiple="false"
                :max-file-size="20 * 1024 * 1024"
                mode="advanced"
                :choose-label="t('settings.chooseJson')"
                @select="onFileSelect"
                @remove="onFileRemove"
                @clear="clearSelectedFile"
            />
            <CaomeiCheckbox
                v-model="replaceExisting"
                class="settings-check"
                :text="t('settings.replaceExisting')"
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
                {{ t('settings.importDone', {lists: importResult.lists, tasks: importResult.tasks, tags: importResult.tags}) }}
            </p>
            <div class="settings-actions">
                <CaomeiButton
                    variant="primary"
                    :disabled="!importPackage"
                    :loading="importing"
                    @click="importJson"
                >
                    {{ t('settings.startImport') }}
                </CaomeiButton>
            </div>
        </section>

        <section class="settings-card" :aria-label="t('settings.importIcs')">
            <h2>{{ t('settings.importIcs') }}</h2>
            <p>
                {{ t('settings.importIcsDesc') }}
            </p>
            <CaomeiFileUpload
                ref="icsUploadRef"
                v-model="icsFiles"
                accept="text/calendar,.ics"
                :multiple="false"
                :max-file-size="5 * 1024 * 1024"
                mode="advanced"
                :choose-label="t('settings.chooseIcs')"
                @select="onIcsSelect"
                @remove="onIcsRemove"
                @clear="clearIcs"
            />
            <div v-if="icsPreview" class="settings-ics">
                <p class="settings-ics__summary">
                    {{ t('settings.previewSummary', {total: icsPreview.tasks.length, newCount: icsPreview.newCount, conflicts: icsPreview.conflicts}) }}
                </p>
                <ul v-if="icsPreview.tasks.length" class="settings-ics__list">
                    <li
                        v-for="(item, itemIndex) in icsPreview.tasks.slice(0, 30)"
                        :key="`${item.uid}-${itemIndex}`"
                        class="settings-ics__item"
                    >
                        <span class="settings-ics__title">{{ item.title }}</span>
                        <span class="settings-ics__meta">
                            {{ item.status }}<template v-if="item.allDay"> · {{ t('settings.allDay') }}</template>
                            <template v-if="item.tagNames.length"> · {{ item.tagNames.join(' / ') }}</template>
                            <template v-if="item.hasAlarm"> · {{ t('settings.alarmNotImported') }}</template>
                        </span>
                        <span v-if="item.conflictTitle" class="settings-ics__conflict">
                            {{ t('settings.conflict', {title: item.conflictTitle}) }}
                        </span>
                        <span v-if="item.duplicateInFile" class="settings-ics__conflict">
                            {{ t('settings.duplicateUid') }}
                        </span>
                    </li>
                </ul>
                <p v-if="icsPreview.tasks.length > 30" class="settings-ics__meta">
                    {{ t('settings.showFirst30') }}
                </p>
                <ul v-if="icsPreview.issues.length" class="settings-ics__issues">
                    <li v-for="issue in icsPreview.issues.slice(0, 10)" :key="`${issue.line}-${issue.message}`">
                        {{ t('settings.lineMessage', {line: issue.line, message: issue.message}) }}
                    </li>
                </ul>
                <label class="settings-field">
                    <span>{{ t('settings.targetList') }}</span>
                    <CaomeiSelect
                        v-model="icsListId"
                        :options="listOptions"
                        :aria-label="t('settings.targetList')"
                    />
                </label>
                <label class="settings-field">
                    <span>{{ t('settings.uidConflict') }}</span>
                    <CaomeiSelect
                        v-model="icsStrategy"
                        :options="icsStrategyOptions"
                        :aria-label="t('settings.uidConflict')"
                    />
                </label>
                <div class="settings-actions">
                    <CaomeiButton
                        variant="primary"
                        :loading="icsImporting"
                        :disabled="!icsListId || !icsPreview.tasks.length"
                        @click="importIcsFile"
                    >
                        {{ t('settings.startIcs') }}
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
                {{ t('settings.icsDone', {created: icsResult.created, updated: icsResult.updated, skipped: icsResult.skipped, tags: icsResult.tagsCreated}) }}
            </p>
        </section>

        <section class="settings-card" :aria-label="t('settings.shareJoin')">
            <h2>{{ t('settings.shareJoin') }}</h2>
            <p>{{ t('settings.shareJoinDesc') }}</p>
            <div class="settings-actions settings-invite">
                <CaomeiInput
                    v-model="inviteCode"
                    :placeholder="t('settings.inviteCode')"
                    :aria-label="t('settings.inviteCode')"
                />
                <CaomeiButton
                    variant="primary"
                    :loading="joining"
                    :disabled="!inviteCode.trim()"
                    @click="redeemInvite"
                >
                    {{ t('settings.join') }}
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

        <section class="settings-card" :aria-label="t('settings.shortcuts')">
            <h2>{{ t('settings.shortcuts') }}</h2>
            <dl class="settings-meta">
                <div><dt>Alt + N</dt><dd>{{ t('settings.shortcutFocus') }}</dd></div>
                <div><dt>Alt + M</dt><dd>{{ t('settings.shortcutMyDay') }}</dd></div>
                <div><dt>Alt + L</dt><dd>{{ t('settings.shortcutLists') }}</dd></div>
                <div><dt>Alt + S</dt><dd>{{ t('settings.shortcutSearch') }}</dd></div>
                <div><dt>/</dt><dd>{{ t('settings.shortcutSearchSlash') }}</dd></div>
            </dl>
            <p class="settings-hint">
                {{ t('settings.noGlobalHotkey') }}
            </p>
        </section>

        <section class="settings-card" :aria-label="t('settings.notifications')">
            <h2>{{ t('settings.notifications') }}</h2>
            <SettingsNotifications />
            <label class="settings-switch">
                <CaomeiSwitch
                    :model-value="shareNotifyEnabled"
                    :disabled="shareNotifySaving"
                    @update:model-value="setShareNotifyEnabled"
                />
                <span>{{ t('settings.shareNotify') }}</span>
            </label>
            <p class="settings-hint">
                {{ t('settings.shareNotifyHint') }}
            </p>
        </section>

        <section class="settings-card" :aria-label="t('settings.taskInput')">
            <h2>{{ t('settings.quickAdd') }}</h2>
            <p>{{ t('settings.quickAddDesc') }}</p>
            <label v-if="quickAddState.ready" class="settings-switch">
                <CaomeiSwitch
                    :model-value="quickAddEnabled"
                    @update:model-value="setQuickAddEnabled"
                />
                <span>{{ t('settings.quickAddToggle') }}</span>
            </label>
            <p v-else class="settings-hint">
                {{ t('settings.readingLocal') }}
            </p>
        </section>

        <section class="settings-card" :aria-label="t('settings.appearance')">
            <h2>{{ t('settings.appearance') }}</h2>
            <p>{{ t('settings.themeLive') }}</p>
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
                    :aria-label="t('settings.themeAria')"
                    @update:model-value="changeTheme"
                />
            </label>
        </section>

        <section class="settings-card" :aria-label="t('settings.account')">
            <h2>{{ t('settings.account') }}</h2>
            <div class="settings-profile">
                <UserAvatar
                    :image="user?.image"
                    :name="user?.name"
                    :email="user?.email"
                    size="lg"
                />
                <div class="settings-profile__text">
                    <p class="settings-profile__name">
                        {{ user?.name ?? '—' }}
                    </p>
                    <p class="settings-profile__email">
                        {{ user?.email ?? t('settings.notLoggedIn') }}
                    </p>
                </div>
            </div>
            <div class="settings-actions">
                <NuxtLink to="/profile" class="settings-link">
                    {{ t('settings.openProfile') }}
                </NuxtLink>
                <CaomeiButton
                    variant="ghost"
                    tone="danger"
                    @click="logout"
                >
                    {{ t('settings.logout') }}
                </CaomeiButton>
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import type { ExportPackage } from '~~/shared/validation/export'
import type { IcsImportPreview, IcsImportResult, IcsImportStrategy } from '~~/shared/types/ics-import'
import type { UserSettingsPatch } from '~~/shared/validation/preferences'
import { currentTimeZone } from '~~/shared/utils/dates'

const { user, logout } = useAuth()
const { t, locale, setLocale } = useI18n({ useScope: 'global' })
const localeCookie = useCookie<string>('caomei-todo-locale', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const { mode, setMode } = useAppTheme()
const { lists, refresh: refreshLists } = useLists()
const { refresh: refreshCounts } = useSmartListCounts()
const { refresh: refreshTags } = useTags()
const { state: quickAddState, refresh: refreshQuickAddSettings, setEnabled: setQuickAddEnabledRaw } = useQuickAddSettings()
const { settings: generalSettings, refresh: refreshPreferences, save: savePreferences } = useUserPreferences()

await refreshPreferences()

const preferencesSaving = ref(false)
const preferencesError = ref('')
const weekStartOptions = computed(() => [
    { label: t('settings.weekStartMonday'), value: 'monday' },
    { label: t('settings.weekStartSunday'), value: 'sunday' },
])

type BooleanSettingKey = 'addToTop' | 'pinImportant' | 'confirmDelete' | 'completionSound' | 'shortcutsEnabled'

async function saveSetting(patch: UserSettingsPatch): Promise<void> {
    if (preferencesSaving.value) {
        return
    }
    preferencesSaving.value = true
    preferencesError.value = ''
    try {
        await savePreferences(patch)
    } catch (cause) {
        preferencesError.value = apiErrorMessage(cause)
    } finally {
        preferencesSaving.value = false
    }
}

async function updateBooleanSetting(key: BooleanSettingKey, value: boolean | number): Promise<void> {
    await saveSetting({ [key]: Boolean(value) })
}

async function updateWeekStart(value: string | number | null | undefined): Promise<void> {
    if (value !== 'monday' && value !== 'sunday') {
        return
    }
    await saveSetting({ weekStartsOn: value })
}

const quickAddEnabled = computed(() => quickAddState.value.enabled)

function setQuickAddEnabled(value: boolean): void {
    setQuickAddEnabledRaw(value)
}

onMounted(() => {
    refreshQuickAddSettings()
    void loadShareNotifyPreference()
})

const themeOptions = computed(() => [
    { label: t('settings.themeLight'), value: 'light' },
    { label: t('settings.themeDark'), value: 'dark' },
    { label: t('settings.themeAuto'), value: 'auto' },
])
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
        inviteMessage.value = t('settings.inviteJoined')
        await Promise.all([refreshLists(), refreshCounts()])
    } catch (reason) {
        inviteError.value = true
        inviteMessage.value = (reason as { statusMessage?: string }).statusMessage ?? t('settings.inviteInvalid')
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
const icsStrategyOptions = computed(() => [
    { label: t('settings.icsUpdate'), value: 'update' },
    { label: t('settings.icsSkip'), value: 'skip' },
    { label: t('settings.icsCreate'), value: 'create' },
])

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
        importError.value = t('settings.invalidJson')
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

.settings-profile {
    display: flex;
    align-items: center;
    gap: 12px;
}

.settings-profile__text {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
}

.settings-profile__name,
.settings-profile__email {
    overflow-wrap: anywhere;
}

.settings-profile .settings-profile__name {
    color: var(--caomei-color-text);
    font-size: 15px;
    font-weight: 600;
}

.settings-profile .settings-profile__email {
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
