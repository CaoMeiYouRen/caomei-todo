<template>
    <div class="notify-settings">
        <section class="notify-block" :aria-label="t('notify.push')">
            <h3>{{ t('notify.push') }}</h3>
            <p>
                {{ t('notify.pushDesc') }}
                {{ t('notify.pushDesc2') }}
            </p>
            <dl class="notify-status">
                <div>
                    <dt>{{ t('notify.capability') }}</dt>
                    <dd>{{ detected ? (capability.pushSupported ? t('notify.supported') : t('notify.unsupported')) : t('notify.detecting') }}</dd>
                </div>
                <div>
                    <dt>{{ t('notify.permission') }}</dt>
                    <dd>{{ detected ? modeLabel : t('notify.detecting') }}</dd>
                </div>
                <div>
                    <dt>{{ t('notify.install') }}</dt>
                    <dd>{{ detected ? (standalone ? t('notify.installed') : t('notify.tab')) : t('notify.detecting') }}</dd>
                </div>
            </dl>
            <p v-if="detected && capability.mode === 'unsupported'" class="notify-hint">
                {{ t('notify.noPush') }}
            </p>
            <p v-else-if="detected && capability.needsBrowserSettings" class="notify-hint">
                {{ t('notify.permissionHint') }}
            </p>
            <p v-else-if="detected && capability.suggestInstall" class="notify-hint">
                {{ t('notify.installHint') }}
            </p>
            <div class="notify-actions">
                <CaomeiButton
                    v-if="detected && capability.canSubscribe"
                    variant="primary"
                    :loading="pushState.busy"
                    @click="onSubscribe"
                >
                    {{ pushState.subscribed ? t('notify.resubscribe') : t('notify.enable') }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="pushState.subscribed"
                    variant="secondary"
                    :disabled="pushState.busy"
                    @click="unsubscribePush"
                >
                    {{ t('notify.disable') }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="detected && capability.suggestInstall && installPrompt"
                    variant="secondary"
                    @click="installApp"
                >
                    {{ t('notify.installAction') }}
                </CaomeiButton>
            </div>
            <p
                v-if="installMessage"
                class="notify-hint"
                role="status"
            >
                {{ installMessage }}
            </p>
            <p
                v-if="pushState.error"
                class="notify-error"
                role="alert"
            >
                {{ pushState.error }}
            </p>
        </section>

        <section class="notify-block" :aria-label="t('notify.external')">
            <h3>{{ t('notify.external') }}</h3>
            <p>{{ t('notify.externalDesc') }}</p>
            <ul v-if="channels.length" class="notify-channel-list">
                <li
                    v-for="channel in channels"
                    :key="channel.id"
                    class="notify-channel"
                >
                    <span>{{ channelKindLabel(channel.kind) }}</span>
                    <span class="notify-channel__meta">{{ channel.enabled ? t('notify.enabled') : t('notify.disabled') }}</span>
                    <button
                        type="button"
                        class="notify-link-button"
                        @click="removeChannel(channel.id)"
                    >
                        {{ t('common.delete') }}
                    </button>
                </li>
            </ul>
            <p v-else class="notify-hint">
                {{ t('notify.emptyChannels') }}
            </p>

            <form class="notify-form" @submit.prevent="addChannel">
                <label class="notify-field">
                    <span>{{ t('notify.type') }}</span>
                    <CaomeiSelect
                        v-model="channelKind"
                        :options="channelKindOptions"
                        :aria-label="t('notify.type')"
                    />
                </label>
                <div class="notify-grid">
                    <label
                        v-for="field in currentFields"
                        :key="field.key"
                        class="notify-field"
                    >
                        <span>{{ fieldLabel(field) }}</span>
                        <CaomeiInput
                            v-if="field.type === 'text' || field.type === 'password' || field.type === 'url' || field.type === 'email'"
                            :model-value="stringValue(field.key)"
                            :type="inputType(field)"
                            :autocomplete="field.type === 'password' ? 'new-password' : 'off'"
                            @update:model-value="setConfigValue(field.key, $event)"
                        />
                        <CaomeiInputNumber
                            v-else-if="field.type === 'number'"
                            :model-value="numberValue(field.key)"
                            :min="field.key === 'EMAIL_PORT' ? 1 : undefined"
                            :max="field.key === 'EMAIL_PORT' ? 65535 : undefined"
                            :use-grouping="false"
                            @update:model-value="setConfigValue(field.key, $event)"
                        />
                        <CaomeiSelect
                            v-else-if="field.type === 'select'"
                            :model-value="stringValue(field.key)"
                            :options="field.options?.map((option) => ({...option, label: localizeText(option.label)}))"
                            @update:model-value="setConfigValue(field.key, $event)"
                        />
                        <CaomeiSwitch
                            v-else
                            :model-value="booleanValue(field.key)"
                            @update:model-value="setConfigValue(field.key, $event)"
                        />
                    </label>
                </div>
                <p
                    v-if="channelError"
                    class="notify-error"
                    role="alert"
                >
                    {{ channelError }}
                </p>
                <div class="notify-actions">
                    <CaomeiButton
                        type="submit"
                        variant="primary"
                        :loading="savingChannel"
                    >
                        {{ t('notify.addChannel') }}
                    </CaomeiButton>
                </div>
            </form>
        </section>

        <section class="notify-block" :aria-label="t('notify.records')">
            <h3>{{ t('notify.records') }}</h3>
            <div class="notify-inline">
                <CaomeiSelect
                    v-model="testChannel"
                    class="notify-select--inline"
                    :options="testChannelOptions"
                    :aria-label="t('notify.records')"
                />
                <CaomeiButton
                    :loading="testing"
                    @click="sendTest"
                >
                    {{ t('notify.sendTest') }}
                </CaomeiButton>
            </div>
            <p
                v-if="testMessage"
                class="notify-hint"
                :class="{'notify-success': testOk, 'notify-error': !testOk}"
                role="status"
            >
                {{ testMessage }}
            </p>
            <ul
                v-if="deliveries.length"
                class="notify-delivery-list"
                :aria-label="t('notify.records')"
                tabindex="0"
            >
                <li
                    v-for="delivery in deliveries"
                    :key="delivery.id"
                    class="notify-delivery"
                >
                    <div class="notify-delivery__main">
                        <span class="notify-delivery__title">
                            {{ delivery.source === 'test' ? t('notify.test') : t('notify.task') }} · {{ delivery.title }}
                        </span>
                        <span class="notify-delivery__meta">
                            {{ delivery.channel }} · {{ delivery.state }} · {{ t('notify.attempts', {count: delivery.attempts}) }}
                        </span>
                        <span v-if="delivery.lastError" class="notify-delivery__error">
                            {{ delivery.lastError }}
                        </span>
                    </div>
                    <time class="notify-delivery__time" :datetime="delivery.at">
                        {{ formatDateTime(delivery.at) }}
                    </time>
                </li>
            </ul>
            <p v-else class="notify-hint">
                {{ t('notify.emptyDeliveries') }}
            </p>
        </section>
    </div>
</template>

<script setup lang="ts">
const { t, locale } = useI18n({ useScope: 'global' })
import type { NotificationChannelDto, NotificationChannelKind } from '~~/shared/types/channels'
import type { ReminderChannel, ReminderDeliveryDto } from '~~/shared/types/reminders'
import { channelDefinitions, getChannelDefinition, type ChannelDefinition, type ChannelField } from '~~/shared/channels/registry'

const requestFetch = useRequestFetch()
const {
    state: pushState,
    refresh: refreshPush,
    subscribe: subscribePush,
    unsubscribe: unsubscribePush,
} = usePushSubscription()
const {
    capability,
    detected,
    standalone,
    installPrompt,
    promptInstall,
    refresh: refreshCapability,
} = usePushCapability()

const TEXT_EN: Record<string, string> = {
    '加签密钥（可选）': 'Signing secret (optional)',
    'AccessToken（可选）': 'AccessToken (optional)',
    'HTTP 基础地址': 'HTTP base URL',
    'QQ 号': 'QQ number',
    'QQ 号 / 群号': 'QQ / group number',
    'SMTP 主机': 'SMTP host',
    主题: 'Topic',
    '企业 ID': 'Corp ID',
    '使用 SSL': 'Use SSL',
    发件账号: 'Sender account',
    '密码 / 授权码': 'Password / auth code',
    '应用 AgentID': 'Agent ID',
    '应用 Secret': 'App secret',
    '接收 ID': 'Recipient ID',
    接收成员: 'Recipient member',
    接收类型: 'Recipient type',
    '推送 Key': 'Push key',
    推送地址: 'Push URL',
    收件地址: 'Recipient address',
    '机器人 QQ（可选）': 'Bot QQ (optional)',
    '机器人 Token': 'Bot token',
    '机器人 key': 'Bot key',
    消息类型: 'Message type',
    私聊: 'Direct',
    端口: 'Port',
    群号: 'Group number',
    群聊: 'Group',
    '自架地址（可选）': 'Self-hosted URL (optional)',
    '认证（可选）': 'Auth (optional)',
    '@all 或成员账号': '@all or a member account',
}

function localizeText(value: string): string {
    return locale.value === 'en-US' ? (TEXT_EN[value] ?? value) : value
}

const FIELD_LABEL_KEYS: Record<string, string> = {
    receive_id_type: 'notify.recipientType',
    receive_id: 'notify.recipientId',
}

function fieldLabel(field: { key: string, label: string }): string {
    const key = FIELD_LABEL_KEYS[field.key]
    return key ? t(key) : localizeText(field.label)
}

const modeLabel = computed(() => {
    const mode = capability.value.mode
    const labels = {
        unsupported: t('notify.mode.unsupported'),
        denied: t('notify.mode.denied'),
        granted: t('notify.mode.granted'),
        prompt: t('notify.mode.prompt'),
    }
    return labels[mode]
})

const installMessage = ref('')

const channels = ref<NotificationChannelDto[]>([])
const channelKind = ref<NotificationChannelKind>('feishu')
const configValues = reactive<Record<string, string | number | boolean>>({})
const savingChannel = ref(false)
const channelError = ref('')
const testChannel = ref<ReminderChannel>('webpush')
const testing = ref(false)
const testMessage = ref('')
const testOk = ref(false)
const deliveries = ref<ReminderDeliveryDto[]>([])

const channelKindOptions = computed(() => channelDefinitions.map((definition) => ({
    label: channelKindLabel(definition.kind),
    value: definition.kind,
})))

const testChannelOptions = computed<Array<{ label: string, value: ReminderChannel }>>(() => [
    { label: t('notify.push'), value: 'webpush' },
    ...channelDefinitions.map((definition) => ({ label: channelKindLabel(definition.kind), value: definition.kind })),
])

const currentDefinition = computed<ChannelDefinition>(() => getChannelDefinition(channelKind.value) ?? channelDefinitions[0] as ChannelDefinition)
const currentFields = computed(() => currentDefinition.value.fields)

function resetConfig(): void {
    for (const key of Object.keys(configValues)) {
        delete configValues[key]
    }
    for (const field of currentFields.value) {
        configValues[field.key] = field.default ?? (field.type === 'switch' ? false : field.type === 'number' ? '' : '')
    }
}

watch(channelKind, resetConfig, { immediate: true })

function stringValue(key: string): string {
    const value = configValues[key]
    if (value === undefined || value === null) {
        return ''
    }
    return typeof value === 'string' ? value : String(value)
}

function numberValue(key: string): number | null {
    const value = configValues[key]
    if (value === undefined || value === null || value === '') {
        return null
    }
    const parsed = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(parsed) ? parsed : null
}

function booleanValue(key: string): boolean {
    return Boolean(configValues[key])
}

function setConfigValue(key: string, value: string | number | boolean | null | undefined): void {
    configValues[key] = value ?? ''
}

function inputType(field: ChannelField): 'text' | 'password' | 'url' | 'email' {
    if (field.type === 'password' || field.type === 'url' || field.type === 'email') {
        return field.type
    }
    return 'text'
}

const CHANNEL_LABEL_KEYS: Partial<Record<NotificationChannelKind, string>> = {
    feishu: 'notify.channel.feishu',
    dingtalk: 'notify.channel.dingtalk',
    'wechat-app': 'notify.channel.wechatApp',
    'wechat-robot': 'notify.channel.wechatRobot',
    serverchan: 'notify.channel.serverchan',
    'serverchan-turbo': 'notify.channel.serverchanTurbo',
    email: 'notify.channel.email',
    qmsg: 'notify.channel.qmsg',
    xizhi: 'notify.channel.xizhi',
}

function channelKindLabel(kind: NotificationChannelKind): string {
    const key = CHANNEL_LABEL_KEYS[kind]
    return key ? t(key) : (getChannelDefinition(kind)?.label ?? kind)
}

const { dateTime } = useAppDate()

function formatDateTime(value: string): string {
    return dateTime(value)
}

async function loadChannels(): Promise<void> {
    try {
        channels.value = await requestFetch<NotificationChannelDto[]>('/api/notification-channels')
    } catch {
        channels.value = []
    }
}

async function loadDeliveries(): Promise<void> {
    try {
        deliveries.value = await requestFetch<ReminderDeliveryDto[]>('/api/reminders/deliveries')
    } catch {
        deliveries.value = []
    }
}

function buildChannelPayload(): { kind: NotificationChannelKind, enabled: boolean, config: Record<string, string | number | boolean> } {
    return {
        kind: channelKind.value,
        enabled: true,
        config: { ...configValues },
    }
}

async function addChannel(): Promise<void> {
    if (savingChannel.value) {
        return
    }
    savingChannel.value = true
    channelError.value = ''
    try {
        const created = await requestFetch<NotificationChannelDto>('/api/notification-channels', {
            method: 'POST',
            body: buildChannelPayload(),
        })
        channels.value = [...channels.value, created]
        resetConfig()
    } catch (cause) {
        channelError.value = apiErrorMessage(cause)
    } finally {
        savingChannel.value = false
    }
}

async function removeChannel(id: string): Promise<void> {
    channelError.value = ''
    try {
        await requestFetch(`/api/notification-channels/${id}`, { method: 'DELETE' })
        channels.value = channels.value.filter((channel) => channel.id !== id)
    } catch (cause) {
        channelError.value = apiErrorMessage(cause)
    }
}

async function onSubscribe(): Promise<void> {
    await subscribePush()
    refreshCapability()
}

async function installApp(): Promise<void> {
    installMessage.value = ''
    const accepted = await promptInstall()
    standalone.value = accepted || standalone.value
    installMessage.value = accepted ? t('notify.installStarted') : t('notify.installCancelled')
    refreshCapability()
}

async function sendTest(): Promise<void> {
    if (testing.value) {
        return
    }
    testing.value = true
    testMessage.value = ''
    try {
        const result = await requestFetch<{ ok: boolean, channel: string, error: string }>('/api/reminders/test', {
            method: 'POST',
            body: { channel: testChannel.value },
        })
        testOk.value = result.ok
        testMessage.value = result.ok ? t('notify.testSent') : t('notify.testFailed', { error: result.error })
        await loadDeliveries()
    } catch (cause) {
        testOk.value = false
        testMessage.value = apiErrorMessage(cause)
    } finally {
        testing.value = false
    }
}

onMounted(() => {
    void refreshPush()
    void loadChannels()
    void loadDeliveries()
})
</script>

<style scoped lang="scss">
.notify-settings {
    display: flex;
    flex-direction: column;
    gap: 20px;
}

.notify-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.notify-block h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
}

.notify-block p {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
}

.notify-hint {
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.notify-status {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin: 0;
    padding: 8px 10px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
    font-size: 13px;
}

.notify-status div {
    display: flex;
    gap: 6px;
}

.notify-status dt {
    color: var(--caomei-color-text-muted);
}

.notify-status dd {
    margin: 0;
}

.notify-success {
    color: var(--caomei-color-success, #15803d);
}

.notify-error {
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.notify-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.notify-actions :deep(.caomei-button),
.notify-inline :deep(.caomei-button) {
    padding: 0 16px;
}

.notify-inline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.notify-channel-list,
.notify-delivery-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.notify-delivery-list {
    max-height: 360px;
    padding-right: 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
}

.notify-delivery-list:focus-visible {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 2px;
}

.notify-channel {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
    font-size: 14px;
}

.notify-channel__meta {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.notify-link-button {
    min-height: 32px;
    margin-left: auto;
    padding: 0 8px;
    border: 0;
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    font-size: 13px;
}

.notify-link-button:hover {
    color: var(--caomei-color-danger);
}

.notify-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.notify-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.notify-field {
    display: flex;
    min-width: 160px;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.notify-field--wide {
    flex-basis: 100%;
}

.notify-input {
    min-height: 40px;
    padding: 4px 8px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-sm);
    background: var(--caomei-color-bg);
    color: var(--caomei-color-text);
    font: inherit;
    font-size: 14px;
}

.notify-input:focus {
    outline: 2px solid var(--caomei-color-primary);
    outline-offset: 0;
}

.notify-select--inline {
    width: auto;
    min-width: 140px;
}

.notify-check {
    display: inline-flex;
    min-height: 40px;
    align-items: center;
    gap: 6px;
    font-size: 14px;
}

.notify-delivery {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 8px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-md);
}

.notify-delivery__main {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
}

.notify-delivery__title {
    font-size: 14px;
}

.notify-delivery__meta,
.notify-delivery__time {
    color: var(--caomei-color-text-muted);
    font-size: 12px;
}

.notify-delivery__error {
    color: var(--caomei-color-danger);
    font-size: 12px;
}

.notify-delivery__time {
    flex: 0 0 auto;
}
</style>
