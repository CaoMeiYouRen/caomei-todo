<template>
    <div class="notify-settings">
        <section class="notify-block" aria-label="浏览器推送">
            <h3>浏览器推送</h3>
            <p>
                桌面推送不承诺必达：浏览器退出、系统休眠或离线时会延迟，恢复后补发。
                重要提醒请配置外部通道作为兜底。浏览器推送需要 HTTPS，锁屏默认只显示脱敏计数，不显示任务标题。
            </p>
            <dl class="notify-status">
                <div>
                    <dt>能力</dt>
                    <dd>{{ detected ? (capability.pushSupported ? '支持 Web Push' : '不支持 Web Push') : '检测中…' }}</dd>
                </div>
                <div>
                    <dt>权限</dt>
                    <dd>{{ detected ? statusLabel : '检测中…' }}</dd>
                </div>
                <div>
                    <dt>安装</dt>
                    <dd>{{ detected ? (standalone ? '已安装到桌面' : '浏览器标签页') : '检测中…' }}</dd>
                </div>
            </dl>
            <p v-if="detected && capability.mode === 'unsupported'" class="notify-hint">
                当前浏览器不支持 Web Push，可改用外部通道接收提醒。
            </p>
            <p v-else-if="detected && capability.needsBrowserSettings" class="notify-hint">
                请在浏览器站点设置中恢复通知权限，然后刷新本页。
            </p>
            <p v-else-if="detected && capability.suggestInstall" class="notify-hint">
                安装到桌面后，后台与锁屏提醒更稳定；未安装时仍可正常使用。
            </p>
            <div class="notify-actions">
                <CaomeiButton
                    v-if="detected && capability.canSubscribe"
                    variant="primary"
                    :loading="pushState.busy"
                    @click="onSubscribe"
                >
                    {{ pushState.subscribed ? '重新订阅' : '启用通知' }}
                </CaomeiButton>
                <CaomeiButton
                    v-if="pushState.subscribed"
                    variant="secondary"
                    :disabled="pushState.busy"
                    @click="unsubscribePush"
                >
                    关闭通知
                </CaomeiButton>
                <CaomeiButton
                    v-if="detected && capability.suggestInstall && installPrompt"
                    variant="secondary"
                    @click="installApp"
                >
                    安装到桌面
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

        <section class="notify-block" aria-label="外部通道">
            <h3>外部通道</h3>
            <p>Web Push 失败或未确认时，按提醒里配置的顺序升级到外部通道。</p>
            <ul v-if="channels.length" class="notify-channel-list">
                <li
                    v-for="channel in channels"
                    :key="channel.id"
                    class="notify-channel"
                >
                    <span>{{ channelKindLabel(channel.kind) }}</span>
                    <span class="notify-channel__meta">{{ channel.enabled ? '启用' : '停用' }}</span>
                    <button
                        type="button"
                        class="notify-link-button"
                        @click="removeChannel(channel.id)"
                    >
                        删除
                    </button>
                </li>
            </ul>
            <p v-else class="notify-hint">
                还没有外部通道。
            </p>

            <form class="notify-form" @submit.prevent="addChannel">
                <label class="notify-field">
                    <span>类型</span>
                    <CaomeiSelect
                        v-model="channelKind"
                        :options="channelKindOptions"
                        aria-label="外部通道类型"
                    />
                </label>
                <div class="notify-grid">
                    <label
                        v-for="field in currentFields"
                        :key="field.key"
                        class="notify-field"
                    >
                        <span>{{ field.label }}</span>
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
                            :options="field.options"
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
                        添加通道
                    </CaomeiButton>
                </div>
            </form>
        </section>

        <section class="notify-block" aria-label="测试与投递记录">
            <h3>测试与投递记录</h3>
            <div class="notify-inline">
                <CaomeiSelect
                    v-model="testChannel"
                    class="notify-select--inline"
                    :options="testChannelOptions"
                    aria-label="测试通道"
                />
                <CaomeiButton
                    :loading="testing"
                    @click="sendTest"
                >
                    发送测试提醒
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
                aria-label="投递记录"
                tabindex="0"
            >
                <li
                    v-for="delivery in deliveries"
                    :key="delivery.id"
                    class="notify-delivery"
                >
                    <div class="notify-delivery__main">
                        <span class="notify-delivery__title">
                            {{ delivery.source === 'test' ? '测试' : '任务' }} · {{ delivery.title }}
                        </span>
                        <span class="notify-delivery__meta">
                            {{ delivery.channel }} · {{ delivery.state }} · 尝试 {{ delivery.attempts }} 次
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
                暂无投递记录。
            </p>
        </section>
    </div>
</template>

<script setup lang="ts">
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
    statusLabel,
    detected,
    standalone,
    installPrompt,
    promptInstall,
    refresh: refreshCapability,
} = usePushCapability()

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
    label: definition.label,
    value: definition.kind,
})))

const testChannelOptions = computed<Array<{ label: string, value: ReminderChannel }>>(() => [
    { label: '浏览器推送', value: 'webpush' },
    ...channelDefinitions.map((definition) => ({ label: definition.label, value: definition.kind })),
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

function channelKindLabel(kind: NotificationChannelKind): string {
    return getChannelDefinition(kind)?.label ?? kind
}

function formatDateTime(value: string): string {
    return new Intl.DateTimeFormat('zh-CN', {
        dateStyle: 'short',
        timeStyle: 'short',
    }).format(new Date(value))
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
    installMessage.value = accepted ? '已发起安装，请按浏览器提示完成。' : '已取消安装。'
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
        testMessage.value = result.ok ? '测试提醒已发送' : `测试失败：${result.error}`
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
    min-height: 44px;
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

@media (width <= 767px) {
    .notify-delivery-list {
        max-height: 280px;
    }
}
</style>
