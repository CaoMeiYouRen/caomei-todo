import { createHash, randomBytes } from 'node:crypto'
import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { ListInviteDto, ListShareRole } from '../../../shared/types/lists'
import { INVITE_TTL_MAX_HOURS, type CreateListInviteInput } from '../../../shared/validation/lists'
import { uuidv7 } from '../../utils/id'
import { safeRecord } from '../ai/audit'
import { addListMember, assertListRole } from './permissions'

const DEFAULT_TTL_HOURS = 168

interface ListInviteRow {
    id: string
    list_id: string
    role: string
    created_by: string
    expires_at: string | null
    revoked_at: string | null
    used_at: string | null
    used_by: string | null
    created_at: string
    updated_at: string
}

export interface CreatedListInvite {
    invite: ListInviteDto
    /** 明文邀请码只在创建时返回一次，数据库只存哈希。 */
    code: string
}

export interface RedeemedListInvite {
    listId: string
    role: ListShareRole
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

function notFound(message: string): never {
    throw createError({ statusCode: 404, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

function isShareRole(value: unknown): value is ListShareRole {
    return value === 'editor' || value === 'viewer'
}

/** 9 字节随机数 → 12 位 base64url，足够抵抗猜测。 */
export function generateInviteCode(): string {
    return randomBytes(9).toString('base64url')
}

export function hashInviteCode(code: string): string {
    return createHash('sha256').update(code).digest('hex')
}

function mapInvite(row: ListInviteRow): ListInviteDto {
    if (!isShareRole(row.role)) {
        throw new Error('邀请码角色无效')
    }
    return {
        id: row.id,
        role: row.role,
        createdBy: row.created_by,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        usedAt: row.used_at,
        createdAt: row.created_at,
    }
}

/**
 * 创建一次性邀请码；仅列表 owner 可创建，只能授予 editor / viewer。
 */
export async function createListInvite(
    dataSource: DataSource,
    actorId: string,
    listId: string,
    input: CreateListInviteInput,
): Promise<CreatedListInvite> {
    await assertListRole(dataSource, actorId, listId, 'owner')
    const ttlHours = input.ttlHours ?? DEFAULT_TTL_HOURS
    if (ttlHours > INVITE_TTL_MAX_HOURS) {
        badRequest('邀请码有效期过长')
    }
    if (!isShareRole(input.role)) {
        badRequest('邀请码角色无效')
    }
    const code = generateInviteCode()
    const now = new Date()
    const row: ListInviteRow = {
        id: uuidv7(),
        list_id: listId,
        role: input.role,
        created_by: actorId,
        expires_at: new Date(now.getTime() + ttlHours * 3_600_000).toISOString(),
        revoked_at: null,
        used_at: null,
        used_by: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
    }
    await dataSource.query(
        `INSERT INTO list_invites (id, list_id, code_hash, role, created_by, expires_at, revoked_at, used_at, used_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)`,
        [row.id, row.list_id, hashInviteCode(code), row.role, row.created_by, row.expires_at, row.created_at, row.updated_at],
    )
    await safeRecord(dataSource, {
        actorType: 'user',
        actorId,
        action: 'list_invite_create',
        entity: 'list_invite',
        entityId: row.id,
        meta: { listId, role: row.role, expiresAt: row.expires_at },
    })
    return { invite: mapInvite(row), code }
}

/**
 * 列出某列表的邀请码元数据；不返回哈希与明文。仅 owner 可见。
 */
export async function listListInvites(
    dataSource: DataSource,
    actorId: string,
    listId: string,
): Promise<ListInviteDto[]> {
    await assertListRole(dataSource, actorId, listId, 'owner')
    const rows: ListInviteRow[] = await dataSource.query(
        `SELECT id, list_id, role, created_by, expires_at, revoked_at, used_at, used_by, created_at, updated_at
         FROM list_invites
         WHERE list_id = ?
         ORDER BY created_at DESC`,
        [listId],
    )
    return rows.map(mapInvite)
}

/**
 * 撤销未使用的邀请码；已撤销时保持幂等，已使用则拒绝。
 */
export async function revokeListInvite(
    dataSource: DataSource,
    actorId: string,
    listId: string,
    inviteId: string,
): Promise<void> {
    await assertListRole(dataSource, actorId, listId, 'owner')
    const revoked: Array<{ id: string }> = await dataSource.query(
        `UPDATE list_invites SET revoked_at = ?, updated_at = ?
         WHERE id = ? AND list_id = ? AND revoked_at IS NULL AND used_at IS NULL
         RETURNING id`,
        [nowIso(), nowIso(), inviteId, listId],
    )
    if (revoked[0]) {
        await safeRecord(dataSource, {
            actorType: 'user',
            actorId,
            action: 'list_invite_revoke',
            entity: 'list_invite',
            entityId: inviteId,
            meta: { listId },
        })
        return
    }
    const rows: Array<{ used_at: string | null, revoked_at: string | null }> = await dataSource.query(
        'SELECT used_at, revoked_at FROM list_invites WHERE id = ? AND list_id = ?',
        [inviteId, listId],
    )
    const row = rows[0]
    if (!row) {
        notFound('邀请码不存在')
    }
    if (row.used_at) {
        badRequest('邀请码已被使用，无法撤销')
    }
    // 已撤销：幂等返回。
}

/**
 * 兑换邀请码：一次性、可过期、可撤销；兑换后写入成员记录并标记已使用。
 *
 * 不用显式事务：先用条件 UPDATE 原子占用邀请码，再写成员；写入失败时补偿释放占用。
 */
export async function redeemListInvite(
    dataSource: DataSource,
    userId: string,
    code: string,
): Promise<RedeemedListInvite> {
    const codeHash = hashInviteCode(code)
    const rows: ListInviteRow[] = await dataSource.query(
        `SELECT id, list_id, role, created_by, expires_at, revoked_at, used_at, used_by, created_at, updated_at
         FROM list_invites
         WHERE code_hash = ?`,
        [codeHash],
    )
    const invite = rows[0]
    if (!invite) {
        badRequest('邀请码无效')
    }
    if (invite.used_at) {
        badRequest('邀请码已被使用')
    }
    if (invite.revoked_at) {
        badRequest('邀请码已撤销')
    }
    const now = nowIso()
    if (invite.expires_at && invite.expires_at <= now) {
        badRequest('邀请码已过期')
    }
    const listRows: Array<{ owner_id: string }> = await dataSource.query(
        'SELECT owner_id FROM lists WHERE id = ? AND deleted_at IS NULL',
        [invite.list_id],
    )
    if (!listRows[0]) {
        badRequest('邀请码无效')
    }
    if (listRows[0].owner_id === userId) {
        badRequest('你已是该列表的拥有者')
    }
    if (!isShareRole(invite.role)) {
        badRequest('邀请码无效')
    }
    const existing: Array<{ list_id: string }> = await dataSource.query(
        `SELECT list_id FROM list_members
         WHERE list_id = ? AND principal_type = 'user' AND principal_id = ? AND deleted_at IS NULL`,
        [invite.list_id, userId],
    )
    if (existing[0]) {
        badRequest('你已是该列表成员')
    }
    const claimed: Array<{ id: string }> = await dataSource.query(
        `UPDATE list_invites SET used_at = ?, used_by = ?, updated_at = ?
         WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL
         RETURNING id`,
        [now, userId, now, invite.id],
    )
    if (!claimed[0]) {
        badRequest('邀请码已被使用')
    }
    try {
        await addListMember(dataSource, invite.list_id, userId, invite.role)
    } catch (error) {
        await dataSource.query(
            'UPDATE list_invites SET used_at = NULL, used_by = NULL, updated_at = ? WHERE id = ? AND used_by = ?',
            [nowIso(), invite.id, userId],
        )
        throw error
    }
    await safeRecord(dataSource, {
        actorType: 'user',
        actorId: userId,
        action: 'list_invite_redeem',
        entity: 'list',
        entityId: invite.list_id,
        meta: { role: invite.role },
    })
    return { listId: invite.list_id, role: invite.role }
}
