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
    labelKey: string
    value: string | number
}

export interface ChannelField {
    key: string
    label: string
    labelKey: string
    type: ChannelFieldType
    required?: boolean
    default?: string | number | boolean
    options?: ChannelFieldOption[]
    placeholderKey?: string
}

export interface ChannelDefinition {
    kind: NotificationChannelKind
    labelKey: string
    fields: ChannelField[]
}

export const channelDefinitions: ChannelDefinition[] = [
    {
        kind: 'feishu',
        labelKey: 'notify.channel.feishu',
        fields: [
            { key: 'FEISHU_APP_ID', label: 'App ID', labelKey: 'notify.field.feishu.FEISHU_APP_ID', type: 'text', required: true },
            { key: 'FEISHU_APP_SECRET', label: 'App Secret', labelKey: 'notify.field.feishu.FEISHU_APP_SECRET', type: 'password', required: true },
            {
                key: 'receive_id_type',
                label: '接收类型', labelKey: 'notify.field.feishu.receive_id_type',
                type: 'select',
                required: true,
                default: 'open_id',
                options: [
                    { label: 'open_id', labelKey: 'notify.option.feishu.receive_id_type.open_id', value: 'open_id' },
                    { label: 'union_id', labelKey: 'notify.option.feishu.receive_id_type.union_id', value: 'union_id' },
                    { label: 'user_id', labelKey: 'notify.option.feishu.receive_id_type.user_id', value: 'user_id' },
                    { label: 'email', labelKey: 'notify.option.feishu.receive_id_type.email', value: 'email' },
                    { label: 'chat_id', labelKey: 'notify.option.feishu.receive_id_type.chat_id', value: 'chat_id' },
                ],
            },
            { key: 'receive_id', label: '接收 ID', labelKey: 'notify.field.feishu.receive_id', type: 'text', required: true },
        ],
    },
    {
        kind: 'dingtalk',
        labelKey: 'notify.channel.dingtalk',
        fields: [
            { key: 'DINGTALK_ACCESS_TOKEN', label: 'access_token', labelKey: 'notify.field.dingtalk.DINGTALK_ACCESS_TOKEN', type: 'password', required: true },
            { key: 'DINGTALK_SECRET', label: '加签密钥（可选）', labelKey: 'notify.field.dingtalk.DINGTALK_SECRET', type: 'password' },
        ],
    },
    {
        kind: 'wechat-app',
        labelKey: 'notify.channel.wechat-app',
        fields: [
            { key: 'WECHAT_APP_CORPID', label: '企业 ID', labelKey: 'notify.field.wechat-app.WECHAT_APP_CORPID', type: 'text', required: true },
            { key: 'WECHAT_APP_SECRET', label: '应用 Secret', labelKey: 'notify.field.wechat-app.WECHAT_APP_SECRET', type: 'password', required: true },
            { key: 'WECHAT_APP_AGENTID', label: '应用 AgentID', labelKey: 'notify.field.wechat-app.WECHAT_APP_AGENTID', type: 'number', required: true },
            { key: 'touser', label: '接收成员', labelKey: 'notify.field.wechat-app.touser', type: 'text', required: true, default: '@all', placeholderKey: 'notify.placeholder.wechat-app.touser' },
        ],
    },
    {
        kind: 'wechat-robot',
        labelKey: 'notify.channel.wechat-robot',
        fields: [
            { key: 'WECHAT_ROBOT_KEY', label: '机器人 key', labelKey: 'notify.field.wechat-robot.WECHAT_ROBOT_KEY', type: 'password', required: true },
        ],
    },
    {
        kind: 'telegram',
        labelKey: 'notify.channel.telegram',
        fields: [
            { key: 'TELEGRAM_BOT_TOKEN', label: '机器人 Token', labelKey: 'notify.field.telegram.TELEGRAM_BOT_TOKEN', type: 'password', required: true },
            { key: 'TELEGRAM_CHAT_ID', label: 'Chat ID', labelKey: 'notify.field.telegram.TELEGRAM_CHAT_ID', type: 'number', required: true },
        ],
    },
    {
        kind: 'discord',
        labelKey: 'notify.channel.discord',
        fields: [
            { key: 'DISCORD_WEBHOOK', label: 'Webhook URL', labelKey: 'notify.field.discord.DISCORD_WEBHOOK', type: 'url', required: true },
        ],
    },
    {
        kind: 'serverchan',
        labelKey: 'notify.channel.serverchan',
        fields: [
            { key: 'SERVER_CHAN_V3_SENDKEY', label: 'SendKey', labelKey: 'notify.field.serverchan.SERVER_CHAN_V3_SENDKEY', type: 'password', required: true },
        ],
    },
    {
        kind: 'serverchan-turbo',
        labelKey: 'notify.channel.serverchan-turbo',
        fields: [
            { key: 'SERVER_CHAN_TURBO_SENDKEY', label: 'SCTKEY', labelKey: 'notify.field.serverchan-turbo.SERVER_CHAN_TURBO_SENDKEY', type: 'password', required: true },
        ],
    },
    {
        kind: 'ntfy',
        labelKey: 'notify.channel.ntfy',
        fields: [
            { key: 'NTFY_URL', label: '推送地址', labelKey: 'notify.field.ntfy.NTFY_URL', type: 'url', required: true, default: 'https://ntfy.sh' },
            { key: 'NTFY_TOPIC', label: '主题', labelKey: 'notify.field.ntfy.NTFY_TOPIC', type: 'text', required: true },
            { key: 'NTFY_AUTH', label: '认证（可选）', labelKey: 'notify.field.ntfy.NTFY_AUTH', type: 'password' },
        ],
    },
    {
        kind: 'email',
        labelKey: 'notify.channel.email',
        fields: [
            { key: 'EMAIL_TO_ADDRESS', label: '收件地址', labelKey: 'notify.field.email.EMAIL_TO_ADDRESS', type: 'email', required: true },
            { key: 'EMAIL_AUTH_USER', label: '发件账号', labelKey: 'notify.field.email.EMAIL_AUTH_USER', type: 'text', required: true },
            { key: 'EMAIL_AUTH_PASS', label: '密码 / 授权码', labelKey: 'notify.field.email.EMAIL_AUTH_PASS', type: 'password', required: true },
            { key: 'EMAIL_HOST', label: 'SMTP 主机', labelKey: 'notify.field.email.EMAIL_HOST', type: 'text', required: true },
            { key: 'EMAIL_PORT', label: '端口', labelKey: 'notify.field.email.EMAIL_PORT', type: 'number', required: true, default: 465 },
            { key: 'EMAIL_SECURE', label: '使用 SSL', labelKey: 'notify.field.email.EMAIL_SECURE', type: 'switch', default: true },
        ],
    },
    {
        kind: 'qmsg',
        labelKey: 'notify.channel.qmsg',
        fields: [
            { key: 'QMSG_KEY', label: '推送 Key', labelKey: 'notify.field.qmsg.QMSG_KEY', type: 'password', required: true },
            {
                key: 'type',
                label: '消息类型', labelKey: 'notify.field.qmsg.type',
                type: 'select',
                required: true,
                default: 'send',
                options: [
                    { label: '私聊', labelKey: 'notify.option.qmsg.type.send', value: 'send' },
                    { label: '群聊', labelKey: 'notify.option.qmsg.type.group', value: 'group' },
                ],
            },
            { key: 'qq', label: 'QQ 号 / 群号', labelKey: 'notify.field.qmsg.qq', type: 'text', required: true },
            { key: 'bot', label: '机器人 QQ（可选）', labelKey: 'notify.field.qmsg.bot', type: 'text' },
        ],
    },
    {
        kind: 'pushplus',
        labelKey: 'notify.channel.pushplus',
        fields: [
            { key: 'PUSH_PLUS_TOKEN', label: 'Token', labelKey: 'notify.field.pushplus.PUSH_PLUS_TOKEN', type: 'password', required: true },
        ],
    },
    {
        kind: 'pushdeer',
        labelKey: 'notify.channel.pushdeer',
        fields: [
            { key: 'PUSH_DEER_PUSH_KEY', label: 'PushKey', labelKey: 'notify.field.pushdeer.PUSH_DEER_PUSH_KEY', type: 'password', required: true },
            { key: 'PUSH_DEER_ENDPOINT', label: '自架地址（可选）', labelKey: 'notify.field.pushdeer.PUSH_DEER_ENDPOINT', type: 'url', default: 'https://api2.pushdeer.com' },
        ],
    },
    {
        kind: 'xizhi',
        labelKey: 'notify.channel.xizhi',
        fields: [
            { key: 'XI_ZHI_KEY', label: 'Key', labelKey: 'notify.field.xizhi.XI_ZHI_KEY', type: 'password', required: true },
        ],
    },
    {
        kind: 'igot',
        labelKey: 'notify.channel.igot',
        fields: [
            { key: 'I_GOT_KEY', label: '推送 Key', labelKey: 'notify.field.igot.I_GOT_KEY', type: 'password', required: true },
        ],
    },
    {
        kind: 'wxpusher',
        labelKey: 'notify.channel.wxpusher',
        fields: [
            { key: 'WX_PUSHER_APP_TOKEN', label: 'appToken', labelKey: 'notify.field.wxpusher.WX_PUSHER_APP_TOKEN', type: 'password', required: true },
            { key: 'WX_PUSHER_UID', label: 'UID', labelKey: 'notify.field.wxpusher.WX_PUSHER_UID', type: 'text', required: true },
        ],
    },
    {
        kind: 'onebot',
        labelKey: 'notify.channel.onebot',
        fields: [
            { key: 'ONE_BOT_BASE_URL', label: 'HTTP 基础地址', labelKey: 'notify.field.onebot.ONE_BOT_BASE_URL', type: 'url', required: true },
            { key: 'ONE_BOT_ACCESS_TOKEN', label: 'AccessToken（可选）', labelKey: 'notify.field.onebot.ONE_BOT_ACCESS_TOKEN', type: 'password' },
            {
                key: 'message_type',
                label: '消息类型', labelKey: 'notify.field.onebot.message_type',
                type: 'select',
                required: true,
                default: 'private',
                options: [
                    { label: '私聊', labelKey: 'notify.option.onebot.message_type.private', value: 'private' },
                    { label: '群聊', labelKey: 'notify.option.onebot.message_type.group', value: 'group' },
                ],
            },
            { key: 'user_id', label: 'QQ 号', labelKey: 'notify.field.onebot.user_id', type: 'number' },
            { key: 'group_id', label: '群号', labelKey: 'notify.field.onebot.group_id', type: 'number' },
        ],
    },
    {
        kind: 'wpush',
        labelKey: 'notify.channel.wpush',
        fields: [
            { key: 'WPUSH_APIKEY', label: 'API Key', labelKey: 'notify.field.wpush.WPUSH_APIKEY', type: 'password', required: true },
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
