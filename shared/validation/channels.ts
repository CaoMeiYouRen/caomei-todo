import { z } from 'zod'

export const notificationChannelKindSchema = z.enum(['feishu', 'serverchan', 'email', 'ntfy'])

export const feishuChannelConfigSchema = z.object({
    appId: z.string().trim().min(1, '缺少飞书 App ID').max(200),
    appSecret: z.string().trim().min(1, '缺少飞书 App Secret').max(500),
    receiveId: z.string().trim().min(1, '缺少接收 ID').max(200),
    receiveIdType: z.enum(['open_id', 'union_id', 'user_id', 'email', 'chat_id']),
})

export const serverChanChannelConfigSchema = z.object({
    sendKey: z.string().trim().min(1, '缺少 Server 酱 SendKey').max(500),
})

export const emailChannelConfigSchema = z.object({
    toAddress: z.string().trim().email('收件地址无效').max(320),
    authUser: z.string().trim().min(1, '缺少发件账号').max(320),
    authPass: z.string().min(1, '缺少发件密码或授权码').max(500),
    host: z.string().trim().min(1, '缺少 SMTP 主机').max(255),
    port: z.number().int().min(1).max(65_535),
    secure: z.boolean().optional(),
})

export const ntfyChannelConfigSchema = z.object({
    url: z.string().trim().url('ntfy 地址无效').max(1000),
    topic: z.string().trim().min(1, '缺少 ntfy 主题').max(200),
    auth: z.string().trim().max(1000).optional(),
})

const enabledSchema = z.boolean().optional()

export const notificationChannelSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('feishu'), enabled: enabledSchema, config: feishuChannelConfigSchema }),
    z.object({ kind: z.literal('serverchan'), enabled: enabledSchema, config: serverChanChannelConfigSchema }),
    z.object({ kind: z.literal('email'), enabled: enabledSchema, config: emailChannelConfigSchema }),
    z.object({ kind: z.literal('ntfy'), enabled: enabledSchema, config: ntfyChannelConfigSchema }),
])

export type NotificationChannelInput = z.infer<typeof notificationChannelSchema>
export type FeishuChannelConfig = z.infer<typeof feishuChannelConfigSchema>
export type ServerChanChannelConfig = z.infer<typeof serverChanChannelConfigSchema>
export type EmailChannelConfig = z.infer<typeof emailChannelConfigSchema>
export type NtfyChannelConfig = z.infer<typeof ntfyChannelConfigSchema>

export type DecryptedChannelConfig =
    | { kind: 'feishu', config: FeishuChannelConfig }
    | { kind: 'serverchan', config: ServerChanChannelConfig }
    | { kind: 'email', config: EmailChannelConfig }
    | { kind: 'ntfy', config: NtfyChannelConfig }
