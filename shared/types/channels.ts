export type NotificationChannelKind = 'feishu' | 'serverchan' | 'email' | 'ntfy'

export interface NotificationChannelDto {
    id: string
    kind: NotificationChannelKind
    enabled: boolean
    createdAt: string
    updatedAt: string
}
