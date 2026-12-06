<template>
    <div class="notify-settings">
        <section class="notify-block" aria-label="浏览器推送">
            <h3>浏览器推送</h3>
            <p>浏览器推送需要 HTTPS；锁屏默认只显示脱敏计数，不显示任务标题。</p>
            <p v-if="!pushState.supported" class="notify-hint">
                当前浏览器不支持 Web Push。
            </p>
            <template v-else>
                <p class="notify-hint">
                    权限：{{ pushState.permission === 'granted' ? '已授权' : pushState.permission === 'denied' ? '已拒绝' : '未授权' }}
                </p>
                <div class="notify-actions">
                    <CaomeiButton
                        variant="primary"
                        size="sm"
                        :loading="pushState.busy"
                        @click="subscribePush"
                    >
                        {{ pushState.subscribed ? '重新订阅' : '启用通知' }}
                    </CaomeiButton>
                    <CaomeiButton
                        v-if="pushState.subscribed"
                        variant="secondary"
                        size="sm"
                        :disabled="pushState.busy"
                        @click="unsubscribePush"
                    >
                        关闭通知
                    </CaomeiButton>
                </div>
                <p
                    v-if="pushState.error"
                    class="notify-error"
                    role="alert"
                >
                    {{ pushState.error }}
                </p>
            </template>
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
                    <select
                        v-model="channelKind"
                        class="notify-input"
                        aria-label="外部通道类型"
                    >
                        <option
                            v-for="option in channelKindOptions"
                            :key="option.value"
                            :value="option.value"
                        >
                            {{ option.label }}
                        </option>
                    </select>
                </label>
                <div v-if="channelKind === 'feishu'" class="notify-grid">
                    <label class="notify-field">
                        <span>App ID</span>
                        <input
                            v-model="feishu.appId"
                            class="notify-input"
                            type="text"
                            autocomplete="off"
                        >
                    </label>
                    <label class="notify-field">
                        <span>App Secret</span>
                        <input
                            v-model="feishu.appSecret"
                            class="notify-input"
                            type="password"
                            autocomplete="new-password"
                        >
                    </label>
                    <label class="notify-field">
                        <span>接收 ID</span>
                        <input
                            v-model="feishu.receiveId"
                            class="notify-input"
                            type="text"
                            autocomplete="off"
                        >
                    </label>
                    <label class="notify-field">
                        <span>接收类型</span>
                        <select v-model="feishu.receiveIdType" class="notify-input">
                            <option
                                v-for="option in feishuIdTypeOptions"
                                :key="option.value"
                                :value="option.value"
                            >
                                {{ option.label }}
                            </option>
                        </select>
                    </label>
                </div>
                <div v-else-if="channelKind === 'serverchan'" class="notify-grid">
                    <label class="notify-field notify-field--wide">
                        <span>SendKey</span>
                        <input
                            v-model="serverChan.sendKey"
                            class="notify-input"
                            type="password"
                            autocomplete="new-password"
                        >
                    </label>
                </div>
                <div v-else-if="channelKind === 'email'" class="notify-grid">
                    <label class="notify-field">
                        <span>收件地址</span>
                        <input
                            v-model="email.toAddress"
                            class="notify-input"
                            type="email"
                            autocomplete="off"
                        >
                    </label>
                    <label class="notify-field">
                        <span>发件账号</span>
                        <input
                            v-model="email.authUser"
                            class="notify-input"
                            type="text"
                            autocomplete="off"
                        >
                    </label>
                    <label class="notify-field">
                        <span>密码 / 授权码</span>
                        <input
                            v-model="email.authPass"
                            class="notify-input"
                            type="password"
                            autocomplete="new-password"
                        >
                    </label>
                    <label class="notify-field">
                        <span>SMTP 主机</span>
                        <input
                            v-model="email.host"
                            class="notify-input"
                            type="text"
                            autocomplete="off"
                        >
                    </label>
                    <label class="notify-field">
                        <span>端口</span>
                        <input
                            v-model.number="email.port"
                            class="notify-input"
                            type="number"
                            min="1"
                            max="65535"
                        >
                    </label>
                    <label class="notify-check">
                        <input v-model="email.secure" type="checkbox">
                        <span>使用 SSL</span>
                    </label>
                </div>
                <div v-else class="notify-grid">
                    <label class="notify-field">
                        <span>ntfy 地址</span>
                        <input
                            v-model="ntfy.url"
                            class="notify-input"
                            type="url"
                            autocomplete="off"
                        >
                    </label>
                    <label class="notify-field">
                        <span>主题</span>
                        <input
                            v-model="ntfy.topic"
                            class="notify-input"
                            type="text"
                            autocomplete="off"
                        >
                    </label>
                    <label class="notify-field notify-field--wide">
                        <span>认证（可选）</span>
                        <input
                            v-model="ntfy.auth"
                            class="notify-input"
                            type="password"
                            autocomplete="new-password"
                        >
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
                        size="sm"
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
                <select
                    v-model="testChannel"
                    class="notify-input notify-input--inline"
                    aria-label="测试通道"
                >
                    <option
                        v-for="option in testChannelOptions"
                        :key="option.value"
                        :value="option.value"
                    >
                        {{ option.label }}
                    </option>
                </select>
                <CaomeiButton
                    size="sm"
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
            <ul v-if="deliveries.length" class="notify-delivery-list">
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

const requestFetch = useRequestFetch()
const {
    state: pushState,
    refresh: refreshPush,
    subscribe: subscribePush,
    unsubscribe: unsubscribePush,
} = usePushSubscription()

const channels = ref<NotificationChannelDto[]>([])
const channelKind = ref<NotificationChannelKind>('feishu')
const feishu = reactive({
    appId: '',
    appSecret: '',
    receiveId: '',
    receiveIdType: 'open_id',
})
const serverChan = reactive({ sendKey: '' })
const email = reactive({
    toAddress: '',
    authUser: '',
    authPass: '',
    host: '',
    port: 465,
    secure: true,
})
const ntfy = reactive({
    url: 'https://ntfy.sh',
    topic: '',
    auth: '',
})
const savingChannel = ref(false)
const channelError = ref('')
const testChannel = ref<ReminderChannel>('webpush')
const testing = ref(false)
const testMessage = ref('')
const testOk = ref(false)
const deliveries = ref<ReminderDeliveryDto[]>([])

const channelKindOptions = [
    { label: '飞书', value: 'feishu' },
    { label: 'Server 酱', value: 'serverchan' },
    { label: '邮件', value: 'email' },
    { label: 'ntfy', value: 'ntfy' },
]

const feishuIdTypeOptions = [
    { label: 'open_id', value: 'open_id' },
    { label: 'union_id', value: 'union_id' },
    { label: 'user_id', value: 'user_id' },
    { label: 'email', value: 'email' },
    { label: 'chat_id', value: 'chat_id' },
]

const testChannelOptions = [
    { label: '浏览器推送', value: 'webpush' },
    { label: '飞书', value: 'feishu' },
    { label: 'Server 酱', value: 'serverchan' },
    { label: '邮件', value: 'email' },
    { label: 'ntfy', value: 'ntfy' },
]

function channelKindLabel(kind: NotificationChannelKind): string {
    return channelKindOptions.find((option) => option.value === kind)?.label ?? kind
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

function buildChannelPayload(): Record<string, unknown> {
    switch (channelKind.value) {
        case 'feishu':
            return { kind: 'feishu', enabled: true, config: { ...feishu } }
        case 'serverchan':
            return { kind: 'serverchan', enabled: true, config: { ...serverChan } }
        case 'email':
            return { kind: 'email', enabled: true, config: { ...email, port: Number(email.port) } }
        default:
            return {
                kind: 'ntfy',
                enabled: true,
                config: {
                    url: ntfy.url,
                    topic: ntfy.topic,
                    ...(ntfy.auth ? { auth: ntfy.auth } : {}),
                },
            }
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
        if (channelKind.value === 'feishu') {
            feishu.appSecret = ''
        } else if (channelKind.value === 'serverchan') {
            serverChan.sendKey = ''
        } else if (channelKind.value === 'email') {
            email.authPass = ''
        } else {
            ntfy.auth = ''
        }
        channels.value = [...channels.value, created]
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

.notify-input--inline {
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
