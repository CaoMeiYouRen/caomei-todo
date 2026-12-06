import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { NotificationChannelDto, NotificationChannelKind } from '../../../shared/types/channels'
import {
    emailChannelConfigSchema,
    feishuChannelConfigSchema,
    ntfyChannelConfigSchema,
    serverChanChannelConfigSchema,
    type DecryptedChannelConfig,
    type NotificationChannelInput,
} from '../../../shared/validation/channels'
import { encryptJson, decryptJson } from '../../utils/crypto'
import { uuidv7 } from '../../utils/id'

interface ChannelRow {
    id: string
    user_id: string
    kind: NotificationChannelKind
    config_encrypted: string
    enabled: boolean | number
    created_at: string
    updated_at: string
}

export type EnabledChannel = DecryptedChannelConfig & { id: string }

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

function mapChannel(row: ChannelRow): NotificationChannelDto {
    return {
        id: row.id,
        kind: row.kind,
        enabled: Boolean(row.enabled),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    }
}

function decryptChannel(row: ChannelRow): EnabledChannel {
    const raw: unknown = decryptJson(row.config_encrypted)
    switch (row.kind) {
        case 'feishu':
            return { id: row.id, kind: 'feishu', config: feishuChannelConfigSchema.parse(raw) }
        case 'serverchan':
            return { id: row.id, kind: 'serverchan', config: serverChanChannelConfigSchema.parse(raw) }
        case 'email':
            return { id: row.id, kind: 'email', config: emailChannelConfigSchema.parse(raw) }
        case 'ntfy':
            return { id: row.id, kind: 'ntfy', config: ntfyChannelConfigSchema.parse(raw) }
        default:
            throw new Error('未知的推送通道类型')
    }
}

export async function listChannels(dataSource: DataSource, userId: string): Promise<NotificationChannelDto[]> {
    const rows = await dataSource.query(
        `SELECT id, user_id, kind, config_encrypted, enabled, created_at, updated_at
         FROM notification_channels WHERE user_id = ?
         ORDER BY created_at ASC`,
        [userId],
    ) as ChannelRow[]
    return rows.map(mapChannel)
}

export async function createChannel(
    dataSource: DataSource,
    userId: string,
    input: NotificationChannelInput,
): Promise<NotificationChannelDto> {
    const id = uuidv7()
    const now = nowIso()
    await dataSource.query(
        `INSERT INTO notification_channels (id, user_id, kind, config_encrypted, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, userId, input.kind, encryptJson(input.config), (input.enabled ?? true) ? 1 : 0, now, now],
    )
    return {
        id,
        kind: input.kind,
        enabled: input.enabled ?? true,
        createdAt: now,
        updatedAt: now,
    }
}

async function selectOwnedChannel(dataSource: DataSource, userId: string, id: string): Promise<ChannelRow> {
    const rows = await dataSource.query(
        `SELECT id, user_id, kind, config_encrypted, enabled, created_at, updated_at
         FROM notification_channels WHERE id = ? AND user_id = ?`,
        [id, userId],
    ) as ChannelRow[]
    const row = rows[0]
    if (!row) {
        notFound('推送通道不存在')
    }
    return row
}

export async function updateChannel(
    dataSource: DataSource,
    userId: string,
    id: string,
    input: NotificationChannelInput,
): Promise<NotificationChannelDto> {
    const existing = await selectOwnedChannel(dataSource, userId, id)
    const now = nowIso()
    await dataSource.query(
        `UPDATE notification_channels
         SET kind = ?, config_encrypted = ?, enabled = ?, updated_at = ?
         WHERE id = ?`,
        [input.kind, encryptJson(input.config), (input.enabled ?? true) ? 1 : 0, now, existing.id],
    )
    return {
        id: existing.id,
        kind: input.kind,
        enabled: input.enabled ?? true,
        createdAt: existing.created_at,
        updatedAt: now,
    }
}

export async function deleteChannel(dataSource: DataSource, userId: string, id: string): Promise<void> {
    const existing = await selectOwnedChannel(dataSource, userId, id)
    await dataSource.query('DELETE FROM notification_channels WHERE id = ?', [existing.id])
}

export async function listEnabledChannels(
    dataSource: DataSource,
    userId: string,
    kind: NotificationChannelKind,
): Promise<EnabledChannel[]> {
    const rows = await dataSource.query(
        `SELECT id, user_id, kind, config_encrypted, enabled, created_at, updated_at
         FROM notification_channels
         WHERE user_id = ? AND kind = ? AND enabled = 1
         ORDER BY created_at ASC`,
        [userId, kind],
    ) as ChannelRow[]
    return rows.map(decryptChannel)
}
