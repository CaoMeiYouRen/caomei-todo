import type { NotificationChannelKind } from '../channels/registry'

export type { NotificationChannelKind }

export interface NotificationChannelDto {
    id: string
    kind: NotificationChannelKind
    enabled: boolean
    createdAt: string
    updatedAt: string
}
