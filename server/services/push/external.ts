import type { DataSource } from 'typeorm'
import { CustomEmail, Feishu, Ntfy, ServerChanV3, type SendResponse } from 'push-all-in-one'
import type { NotificationChannelKind } from '../../../shared/types/channels'
import { listEnabledChannels, type EnabledChannel } from '../channels'
import { resolveReminderReceiver } from '../reminders'
import type { DispatchResult, FireDispatcher, ReminderFireRow } from '../reminders/types'

interface ChannelSendResult {
    ok: boolean
    retryable: boolean
    error: string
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
    try {
        switch (channel.kind) {
            case 'feishu': {
                const client = new Feishu({
                    FEISHU_APP_ID: channel.config.appId,
                    FEISHU_APP_SECRET: channel.config.appSecret,
                })
                return responseResult(await client.send(title, desp, {
                    receive_id_type: channel.config.receiveIdType,
                    receive_id: channel.config.receiveId,
                    msg_type: 'text',
                }))
            }
            case 'serverchan': {
                const client = new ServerChanV3({ SERVER_CHAN_V3_SENDKEY: channel.config.sendKey })
                return responseResult(await client.send(title, desp))
            }
            case 'email': {
                const client = new CustomEmail({
                    EMAIL_TYPE: 'text',
                    EMAIL_TO_ADDRESS: channel.config.toAddress,
                    EMAIL_AUTH_USER: channel.config.authUser,
                    EMAIL_AUTH_PASS: channel.config.authPass,
                    EMAIL_HOST: channel.config.host,
                    EMAIL_PORT: channel.config.port,
                    EMAIL_SECURE: channel.config.secure,
                })
                return responseResult(await client.send(title, desp))
            }
            case 'ntfy': {
                const client = new Ntfy({
                    NTFY_URL: channel.config.url,
                    NTFY_TOPIC: channel.config.topic,
                    NTFY_AUTH: channel.config.auth,
                })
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
