import type { DataSource } from 'typeorm'
import {
    CustomEmail,
    Dingtalk,
    Discord,
    Feishu,
    IGot,
    Ntfy,
    OneBot,
    PushDeer,
    PushPlus,
    Qmsg,
    ServerChanTurbo,
    ServerChanV3,
    Telegram,
    WPush,
    WechatApp,
    WechatRobot,
    WxPusher,
    XiZhi,
    type SendResponse,
} from 'push-all-in-one'
import type { NotificationChannelKind } from '../../../shared/types/channels'
import { listEnabledChannels, type EnabledChannel } from '../channels'
import { resolveReminderReceiver } from '../reminders'
import type { DispatchResult, FireDispatcher, ReminderFireRow } from '../reminders/types'

interface ChannelSendResult {
    ok: boolean
    retryable: boolean
    error: string
}

function text(config: Record<string, unknown>, key: string, fallback = ''): string {
    const value = config[key]
    if (value === undefined || value === null) {
        return fallback
    }
    return typeof value === 'string' ? value : String(value)
}

function numberValue(config: Record<string, unknown>, key: string, fallback = 0): number {
    const value = config[key]
    const parsed = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(parsed) ? parsed : fallback
}

function booleanValue(config: Record<string, unknown>, key: string, fallback = false): boolean {
    const value = config[key]
    if (typeof value === 'boolean') {
        return value
    }
    if (value === 'true' || value === 1 || value === '1') {
        return true
    }
    if (value === 'false' || value === 0 || value === '0') {
        return false
    }
    return fallback
}

/**
 * 兼容 M2 早期四个通道的 camelCase 配置；新通道直接使用 push-all-in-one 的键名。
 */
function normalizeConfig(kind: NotificationChannelKind, config: Record<string, unknown>): Record<string, unknown> {
    if (kind === 'feishu') {
        return {
            ...config,
            FEISHU_APP_ID: config.FEISHU_APP_ID ?? config.appId,
            FEISHU_APP_SECRET: config.FEISHU_APP_SECRET ?? config.appSecret,
            receive_id_type: config.receive_id_type ?? config.receiveIdType,
            receive_id: config.receive_id ?? config.receiveId,
        }
    }
    if (kind === 'serverchan') {
        return {
            ...config,
            SERVER_CHAN_V3_SENDKEY: config.SERVER_CHAN_V3_SENDKEY ?? config.sendKey,
        }
    }
    if (kind === 'ntfy') {
        return {
            ...config,
            NTFY_URL: config.NTFY_URL ?? config.url,
            NTFY_TOPIC: config.NTFY_TOPIC ?? config.topic,
            NTFY_AUTH: config.NTFY_AUTH ?? config.auth,
        }
    }
    if (kind === 'email') {
        return {
            ...config,
            EMAIL_TO_ADDRESS: config.EMAIL_TO_ADDRESS ?? config.toAddress,
            EMAIL_AUTH_USER: config.EMAIL_AUTH_USER ?? config.authUser,
            EMAIL_AUTH_PASS: config.EMAIL_AUTH_PASS ?? config.authPass,
            EMAIL_HOST: config.EMAIL_HOST ?? config.host,
            EMAIL_PORT: config.EMAIL_PORT ?? config.port,
            EMAIL_SECURE: config.EMAIL_SECURE ?? config.secure,
        }
    }
    return config
}

function responseResult(response: SendResponse): ChannelSendResult {
    if (response.status >= 200 && response.status < 400) {
        return { ok: true, retryable: false, error: '' }
    }
    return {
        ok: false,
        retryable: response.status >= 500,
        error: response.statusText || `通道返回 ${response.status}`,
    }
}

function errorResult(error: unknown): ChannelSendResult {
    const statusCode = (error as { statusCode?: number, status?: number }).statusCode
        ?? (error as { status?: number }).status
    return {
        ok: false,
        retryable: statusCode === undefined || statusCode >= 500,
        error: error instanceof Error ? error.message : '通道发送失败',
    }
}

async function sendWithChannel(channel: EnabledChannel, title: string, desp: string): Promise<ChannelSendResult> {
    const config = normalizeConfig(channel.kind, channel.config)
    try {
        switch (channel.kind) {
            case 'feishu': {
                const client = new Feishu({
                    FEISHU_APP_ID: text(config, 'FEISHU_APP_ID'),
                    FEISHU_APP_SECRET: text(config, 'FEISHU_APP_SECRET'),
                })
                return responseResult(await client.send(title, desp, {
                    receive_id_type: text(config, 'receive_id_type', 'open_id') as 'open_id' | 'union_id' | 'user_id' | 'email' | 'chat_id',
                    receive_id: text(config, 'receive_id'),
                    msg_type: 'text',
                }))
            }
            case 'dingtalk': {
                const client = new Dingtalk({
                    DINGTALK_ACCESS_TOKEN: text(config, 'DINGTALK_ACCESS_TOKEN'),
                    DINGTALK_SECRET: text(config, 'DINGTALK_SECRET'),
                })
                return responseResult(await client.send(title, desp))
            }
            case 'wechat-app': {
                const client = new WechatApp({
                    WECHAT_APP_CORPID: text(config, 'WECHAT_APP_CORPID'),
                    WECHAT_APP_SECRET: text(config, 'WECHAT_APP_SECRET'),
                    WECHAT_APP_AGENTID: numberValue(config, 'WECHAT_APP_AGENTID'),
                })
                return responseResult(await client.send(title, desp, {
                    msgtype: 'text',
                    touser: text(config, 'touser', '@all'),
                }))
            }
            case 'wechat-robot': {
                const client = new WechatRobot({ WECHAT_ROBOT_KEY: text(config, 'WECHAT_ROBOT_KEY') })
                return responseResult(await client.send(title, desp))
            }
            case 'telegram': {
                const client = new Telegram({
                    TELEGRAM_BOT_TOKEN: text(config, 'TELEGRAM_BOT_TOKEN'),
                    TELEGRAM_CHAT_ID: numberValue(config, 'TELEGRAM_CHAT_ID'),
                })
                return responseResult(await client.send(title, desp))
            }
            case 'discord': {
                const client = new Discord({ DISCORD_WEBHOOK: text(config, 'DISCORD_WEBHOOK') })
                return responseResult(await client.send(title, desp))
            }
            case 'serverchan': {
                const client = new ServerChanV3({ SERVER_CHAN_V3_SENDKEY: text(config, 'SERVER_CHAN_V3_SENDKEY') })
                return responseResult(await client.send(title, desp))
            }
            case 'serverchan-turbo': {
                const client = new ServerChanTurbo({ SERVER_CHAN_TURBO_SENDKEY: text(config, 'SERVER_CHAN_TURBO_SENDKEY') })
                return responseResult(await client.send(title, desp))
            }
            case 'ntfy': {
                const client = new Ntfy({
                    NTFY_URL: text(config, 'NTFY_URL'),
                    NTFY_TOPIC: text(config, 'NTFY_TOPIC'),
                    NTFY_AUTH: text(config, 'NTFY_AUTH') || undefined,
                })
                return responseResult(await client.send(title, desp))
            }
            case 'email': {
                const client = new CustomEmail({
                    EMAIL_TYPE: 'text',
                    EMAIL_TO_ADDRESS: text(config, 'EMAIL_TO_ADDRESS'),
                    EMAIL_AUTH_USER: text(config, 'EMAIL_AUTH_USER'),
                    EMAIL_AUTH_PASS: text(config, 'EMAIL_AUTH_PASS'),
                    EMAIL_HOST: text(config, 'EMAIL_HOST'),
                    EMAIL_PORT: numberValue(config, 'EMAIL_PORT', 465),
                    EMAIL_SECURE: booleanValue(config, 'EMAIL_SECURE', true),
                })
                return responseResult(await client.send(title, desp))
            }
            case 'qmsg': {
                const client = new Qmsg({ QMSG_KEY: text(config, 'QMSG_KEY') })
                return responseResult(await client.send(title, desp, {
                    type: text(config, 'type', 'send') as 'send' | 'group',
                    qq: text(config, 'qq'),
                    bot: text(config, 'bot') || undefined,
                }))
            }
            case 'pushplus': {
                const client = new PushPlus({ PUSH_PLUS_TOKEN: text(config, 'PUSH_PLUS_TOKEN') })
                return responseResult(await client.send(title, desp))
            }
            case 'pushdeer': {
                const client = new PushDeer({
                    PUSH_DEER_PUSH_KEY: text(config, 'PUSH_DEER_PUSH_KEY'),
                    PUSH_DEER_ENDPOINT: text(config, 'PUSH_DEER_ENDPOINT') || undefined,
                })
                return responseResult(await client.send(title, desp))
            }
            case 'xizhi': {
                const client = new XiZhi({ XI_ZHI_KEY: text(config, 'XI_ZHI_KEY') })
                return responseResult(await client.send(title, desp))
            }
            case 'igot': {
                const client = new IGot({ I_GOT_KEY: text(config, 'I_GOT_KEY') })
                return responseResult(await client.send(title, desp))
            }
            case 'wxpusher': {
                const client = new WxPusher({
                    WX_PUSHER_APP_TOKEN: text(config, 'WX_PUSHER_APP_TOKEN'),
                    WX_PUSHER_UID: text(config, 'WX_PUSHER_UID'),
                })
                return responseResult(await client.send(title, desp))
            }
            case 'onebot': {
                const client = new OneBot({
                    ONE_BOT_BASE_URL: text(config, 'ONE_BOT_BASE_URL'),
                    ONE_BOT_ACCESS_TOKEN: text(config, 'ONE_BOT_ACCESS_TOKEN') || undefined,
                })
                if (text(config, 'message_type', 'private') === 'group') {
                    return responseResult(await client.send(title, desp, {
                        message_type: 'group',
                        group_id: numberValue(config, 'group_id'),
                    }))
                }
                return responseResult(await client.send(title, desp, {
                    message_type: 'private',
                    user_id: numberValue(config, 'user_id'),
                }))
            }
            case 'wpush': {
                const client = new WPush({ WPUSH_APIKEY: text(config, 'WPUSH_APIKEY') })
                return responseResult(await client.send(title, desp))
            }
            default:
                return { ok: false, retryable: false, error: '未知的推送通道' }
        }
    } catch (error) {
        return errorResult(error)
    }
}

async function sendToChannels(
    channels: EnabledChannel[],
    title: string,
    desp: string,
): Promise<DispatchResult> {
    let delivered = 0
    let retryable = false
    let lastError = ''
    for (const channel of channels) {
        const result = await sendWithChannel(channel, title, desp)
        if (result.ok) {
            delivered += 1
        } else {
            retryable = retryable || result.retryable
            lastError = result.error
        }
    }
    if (delivered > 0) {
        return { ok: true }
    }
    return { ok: false, error: lastError || '外部通道发送失败', retryable }
}

/**
 * 外部通道投递：按任务的接收者查找同类型启用通道，逐个发送。
 */
export function createExternalDispatcher(dataSource: DataSource): FireDispatcher {
    return async (fire: ReminderFireRow): Promise<DispatchResult> => {
        if (fire.channel === 'webpush') {
            return { ok: false, error: 'Web Push 由专用投递器处理', retryable: false }
        }
        let userId: string
        try {
            userId = (await resolveReminderReceiver(dataSource, fire.task_id)).userId
        } catch {
            return { ok: false, error: '任务不存在或无权提醒', retryable: false }
        }
        const channels = await listEnabledChannels(dataSource, userId, fire.channel)
        if (channels.length === 0) {
            return { ok: false, error: `没有启用的 ${fire.channel} 通道`, retryable: false }
        }
        return sendToChannels(channels, '任务提醒', '点击查看任务')
    }
}

export async function sendTestExternal(
    dataSource: DataSource,
    userId: string,
    kind: NotificationChannelKind,
): Promise<DispatchResult> {
    const channels = await listEnabledChannels(dataSource, userId, kind)
    if (channels.length === 0) {
        return { ok: false, error: `没有启用的 ${kind} 通道`, retryable: false }
    }
    return sendToChannels(channels, '测试提醒', '通知配置成功')
}
