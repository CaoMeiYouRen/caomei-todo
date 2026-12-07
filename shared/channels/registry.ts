export const notificationChannelKinds = [
    'feishu',
    'dingtalk',
    'wechat-app',
    'wechat-robot',
    'telegram',
    'discord',
    'serverchan',
    'serverchan-turbo',
    'ntfy',
    'email',
    'qmsg',
    'pushplus',
    'pushdeer',
    'xizhi',
    'igot',
    'wxpusher',
    'onebot',
    'wpush',
] as const

export type NotificationChannelKind = typeof notificationChannelKinds[number]

export type ChannelFieldType = 'text' | 'password' | 'url' | 'email' | 'number' | 'select' | 'switch'

export interface ChannelFieldOption {
    label: string
    value: string | number
}

export interface ChannelField {
    key: string
    label: string
    type: ChannelFieldType
    required?: boolean
    default?: string | number | boolean
    options?: ChannelFieldOption[]
    placeholder?: string
}

export interface ChannelDefinition {
    kind: NotificationChannelKind
    label: string
    description?: string
    fields: ChannelField[]
}

export const channelDefinitions: ChannelDefinition[] = [
    {
        kind: 'feishu',
        label: '飞书',
        description: '飞书开放平台应用机器人。',
        fields: [
            { key: 'FEISHU_APP_ID', label: 'App ID', type: 'text', required: true },
            { key: 'FEISHU_APP_SECRET', label: 'App Secret', type: 'password', required: true },
            {
                key: 'receive_id_type',
                label: '接收类型',
                type: 'select',
                required: true,
                default: 'open_id',
                options: [
                    { label: 'open_id', value: 'open_id' },
                    { label: 'union_id', value: 'union_id' },
                    { label: 'user_id', value: 'user_id' },
                    { label: 'email', value: 'email' },
                    { label: 'chat_id', value: 'chat_id' },
                ],
            },
            { key: 'receive_id', label: '接收 ID', type: 'text', required: true },
        ],
    },
    {
        kind: 'dingtalk',
        label: '钉钉',
        description: '钉钉群机器人。',
        fields: [
            { key: 'DINGTALK_ACCESS_TOKEN', label: 'access_token', type: 'password', required: true },
            { key: 'DINGTALK_SECRET', label: '加签密钥（可选）', type: 'password' },
        ],
    },
    {
        kind: 'wechat-app',
        label: '企业微信应用',
        description: '企业微信自建应用。',
        fields: [
            { key: 'WECHAT_APP_CORPID', label: '企业 ID', type: 'text', required: true },
            { key: 'WECHAT_APP_SECRET', label: '应用 Secret', type: 'password', required: true },
            { key: 'WECHAT_APP_AGENTID', label: '应用 AgentID', type: 'number', required: true },
            { key: 'touser', label: '接收成员', type: 'text', required: true, default: '@all', placeholder: '@all 或成员账号' },
        ],
    },
    {
        kind: 'wechat-robot',
        label: '企业微信群机器人',
        fields: [
            { key: 'WECHAT_ROBOT_KEY', label: '机器人 key', type: 'password', required: true },
        ],
    },
    {
        kind: 'telegram',
        label: 'Telegram',
        fields: [
            { key: 'TELEGRAM_BOT_TOKEN', label: '机器人 Token', type: 'password', required: true },
            { key: 'TELEGRAM_CHAT_ID', label: 'Chat ID', type: 'number', required: true },
        ],
    },
    {
        kind: 'discord',
        label: 'Discord',
        fields: [
            { key: 'DISCORD_WEBHOOK', label: 'Webhook URL', type: 'url', required: true },
        ],
    },
    {
        kind: 'serverchan',
        label: 'Server 酱³',
        fields: [
            { key: 'SERVER_CHAN_V3_SENDKEY', label: 'SendKey', type: 'password', required: true },
        ],
    },
    {
        kind: 'serverchan-turbo',
        label: 'Server 酱 · Turbo',
        fields: [
            { key: 'SERVER_CHAN_TURBO_SENDKEY', label: 'SCTKEY', type: 'password', required: true },
        ],
    },
    {
        kind: 'ntfy',
        label: 'ntfy',
        fields: [
            { key: 'NTFY_URL', label: '推送地址', type: 'url', required: true, default: 'https://ntfy.sh' },
            { key: 'NTFY_TOPIC', label: '主题', type: 'text', required: true },
            { key: 'NTFY_AUTH', label: '认证（可选）', type: 'password' },
        ],
    },
    {
        kind: 'email',
        label: '邮件',
        description: '自定义 SMTP 邮件。',
        fields: [
            { key: 'EMAIL_TO_ADDRESS', label: '收件地址', type: 'email', required: true },
            { key: 'EMAIL_AUTH_USER', label: '发件账号', type: 'text', required: true },
            { key: 'EMAIL_AUTH_PASS', label: '密码 / 授权码', type: 'password', required: true },
            { key: 'EMAIL_HOST', label: 'SMTP 主机', type: 'text', required: true },
            { key: 'EMAIL_PORT', label: '端口', type: 'number', required: true, default: 465 },
            { key: 'EMAIL_SECURE', label: '使用 SSL', type: 'switch', default: true },
        ],
    },
    {
        kind: 'qmsg',
        label: 'Qmsg 酱',
        fields: [
            { key: 'QMSG_KEY', label: '推送 Key', type: 'password', required: true },
            {
                key: 'type',
                label: '消息类型',
                type: 'select',
                required: true,
                default: 'send',
                options: [
                    { label: '私聊', value: 'send' },
                    { label: '群聊', value: 'group' },
                ],
            },
            { key: 'qq', label: 'QQ 号 / 群号', type: 'text', required: true },
            { key: 'bot', label: '机器人 QQ（可选）', type: 'text' },
        ],
    },
    {
        kind: 'pushplus',
        label: 'PushPlus',
        fields: [
            { key: 'PUSH_PLUS_TOKEN', label: 'Token', type: 'password', required: true },
        ],
    },
    {
        kind: 'pushdeer',
        label: 'PushDeer',
        fields: [
            { key: 'PUSH_DEER_PUSH_KEY', label: 'PushKey', type: 'password', required: true },
            { key: 'PUSH_DEER_ENDPOINT', label: '自架地址（可选）', type: 'url', default: 'https://api2.pushdeer.com' },
        ],
    },
    {
        kind: 'xizhi',
        label: '息知',
        fields: [
            { key: 'XI_ZHI_KEY', label: 'Key', type: 'password', required: true },
        ],
    },
    {
        kind: 'igot',
        label: 'iGot',
        fields: [
            { key: 'I_GOT_KEY', label: '推送 Key', type: 'password', required: true },
        ],
    },
    {
        kind: 'wxpusher',
        label: 'WxPusher',
        fields: [
            { key: 'WX_PUSHER_APP_TOKEN', label: 'appToken', type: 'password', required: true },
            { key: 'WX_PUSHER_UID', label: 'UID', type: 'text', required: true },
        ],
    },
    {
        kind: 'onebot',
        label: 'OneBot',
        description: 'OneBot HTTP 接口。',
        fields: [
            { key: 'ONE_BOT_BASE_URL', label: 'HTTP 基础地址', type: 'url', required: true },
            { key: 'ONE_BOT_ACCESS_TOKEN', label: 'AccessToken（可选）', type: 'password' },
            {
                key: 'message_type',
                label: '消息类型',
                type: 'select',
                required: true,
                default: 'private',
                options: [
                    { label: '私聊', value: 'private' },
                    { label: '群聊', value: 'group' },
                ],
            },
            { key: 'user_id', label: 'QQ 号', type: 'number' },
            { key: 'group_id', label: '群号', type: 'number' },
        ],
    },
    {
        kind: 'wpush',
        label: 'WPush',
        fields: [
            { key: 'WPUSH_APIKEY', label: 'API Key', type: 'password', required: true },
        ],
    },
]

const definitionMap = new Map<NotificationChannelKind, ChannelDefinition>(
    channelDefinitions.map((definition) => [definition.kind, definition]),
)

export function getChannelDefinition(kind: NotificationChannelKind): ChannelDefinition | undefined {
    return definitionMap.get(kind)
}

export function isNotificationChannelKind(value: string): value is NotificationChannelKind {
    return definitionMap.has(value as NotificationChannelKind)
}

/**
 * 用注册表校验配置：必填、基础类型和 OneBot 的接收目标互斥。
 */
export function validateChannelConfig(kind: NotificationChannelKind, config: Record<string, unknown>): string[] {
    const definition = getChannelDefinition(kind)
    if (!definition) {
        return ['未知的推送通道']
    }
    const errors: string[] = []
    for (const field of definition.fields) {
        const value = config[field.key]
        const empty = value === undefined || value === null || value === ''
        if (field.required && empty) {
            errors.push(`请填写${field.label}`)
            continue
        }
        if (empty) {
            continue
        }
        if (field.type === 'number' && (typeof value === 'boolean' || (typeof value !== 'number' && Number.isNaN(Number(value))))) {
            errors.push(`${field.label} 需要是数字`)
        }
        if (field.type === 'switch' && typeof value !== 'boolean') {
            errors.push(`${field.label} 需要是布尔值`)
        }
        if (field.type === 'url' && typeof value === 'string') {
            try {
                const url = new URL(value)
                if (url.protocol !== 'http:' && url.protocol !== 'https:') {
                    errors.push(`${field.label} 需要是 http(s) 地址`)
                }
            } catch {
                errors.push(`${field.label} 需要是有效地址`)
            }
        }
        if (field.type === 'email' && typeof value === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            errors.push(`${field.label} 需要是有效邮箱`)
        }
        if (field.type === 'select' && field.options && !field.options.some((option) => String(option.value) === String(value))) {
            errors.push(`${field.label} 取值无效`)
        }
    }
    if (kind === 'onebot') {
        const messageType = config.message_type
        if (messageType === 'group' && (config.group_id === undefined || config.group_id === '')) {
            errors.push('OneBot 群聊需要填写群号')
        }
        if (messageType === 'private' && (config.user_id === undefined || config.user_id === '')) {
            errors.push('OneBot 私聊需要填写 QQ 号')
        }
    }
    return errors
}
