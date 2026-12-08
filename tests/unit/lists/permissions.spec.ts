import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { backfillListOwners } from '../../../server/database/migrations/create-list-sharing-schema'
import { createList } from '../../../server/services/lists'
import { createListInvite, hashInviteCode, listListInvites, purgeListInvites, redeemListInvite, revokeListInvite } from '../../../server/services/lists/invites'
import { assertListRole, addListMember, resolveListRole } from '../../../server/services/lists/permissions'
import { uuidv7 } from '../../../server/utils/id'

let dataSource: DataSource

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', [id])
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await seedUser('user-1')
    await seedUser('user-2')
    await seedUser('user-3')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('列表角色解析', () => {
    it('回填历史列表 owner，重复执行不产生重复成员', async () => {
        const now = new Date().toISOString()
        await dataSource.query(
            'INSERT INTO lists (id, owner_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            ['list-legacy', 'user-1', '历史列表', now, now],
        )

        await backfillListOwners(dataSource)
        await backfillListOwners(dataSource)

        const rows: Array<{ role: string, deleted_at: string | null }> = await dataSource.query(
            'SELECT role, deleted_at FROM list_members WHERE list_id = ? AND principal_type = ? AND principal_id = ?',
            ['list-legacy', 'user', 'user-1'],
        )
        expect(rows).toHaveLength(1)
        expect(rows[0]?.role).toBe('owner')
        expect(rows[0]?.deleted_at).toBeNull()
        await expect(resolveListRole(dataSource, 'user-1', 'list-legacy')).resolves.toBe('owner')
    })

    it('新建列表自动写入 owner 成员行', async () => {
        const created = await createList(dataSource, 'user-1', { name: '工作' })
        const rows: Array<{ role: string }> = await dataSource.query(
            'SELECT role FROM list_members WHERE list_id = ? AND principal_type = ? AND principal_id = ?',
            [created.id, 'user', 'user-1'],
        )
        expect(rows[0]?.role).toBe('owner')
    })

    it('owner / editor / viewer 解析正确，非成员返回 null', async () => {
        const list = await createList(dataSource, 'user-1', { name: '共享' })
        const inviteFor = async (role: 'editor' | 'viewer'): Promise<string> => {
            const { code } = await createListInvite(dataSource, 'user-1', list.id, { role })
            return code
        }

        await redeemListInvite(dataSource, 'user-2', await inviteFor('editor'))
        await redeemListInvite(dataSource, 'user-3', await inviteFor('viewer'))

        await expect(resolveListRole(dataSource, 'user-1', list.id)).resolves.toBe('owner')
        await expect(resolveListRole(dataSource, 'user-2', list.id)).resolves.toBe('editor')
        await expect(resolveListRole(dataSource, 'user-3', list.id)).resolves.toBe('viewer')
        await expect(resolveListRole(dataSource, 'user-2', 'missing-list')).resolves.toBeNull()
    })

    it('非成员 404、角色不足 403，软删除成员后失效', async () => {
        const list = await createList(dataSource, 'user-1', { name: '权限' })
        const { code } = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        await redeemListInvite(dataSource, 'user-2', code)

        await expect(assertListRole(dataSource, 'user-3', list.id, 'viewer')).rejects.toMatchObject({ statusCode: 404 })
        await expect(assertListRole(dataSource, 'user-2', list.id, 'editor')).rejects.toMatchObject({ statusCode: 403 })
        await expect(assertListRole(dataSource, 'user-2', list.id, 'viewer')).resolves.toBe('viewer')

        await dataSource.query(
            'UPDATE list_members SET deleted_at = ? WHERE list_id = ? AND principal_type = ? AND principal_id = ?',
            [new Date().toISOString(), list.id, 'user', 'user-2'],
        )
        await expect(resolveListRole(dataSource, 'user-2', list.id)).resolves.toBeNull()
        await expect(assertListRole(dataSource, 'user-2', list.id, 'viewer')).rejects.toMatchObject({ statusCode: 404 })
    })

    it('列表删除后角色不再可见', async () => {
        const list = await createList(dataSource, 'user-1', { name: '待删' })
        await dataSource.query(
            'UPDATE lists SET deleted_at = ? WHERE id = ?',
            [new Date().toISOString(), list.id],
        )
        await expect(resolveListRole(dataSource, 'user-1', list.id)).resolves.toBeNull()
    })

    it('伪造的 owner 成员行不能提权，owner 只由 owner_id 决定', async () => {
        const list = await createList(dataSource, 'user-1', { name: '防提权' })
        const now = new Date().toISOString()
        await dataSource.query(
            `INSERT INTO list_members (list_id, principal_type, principal_id, role, created_at, updated_at, deleted_at)
             VALUES (?, 'user', ?, 'owner', ?, ?, NULL)`,
            [list.id, 'user-2', now, now],
        )

        await expect(resolveListRole(dataSource, 'user-2', list.id)).resolves.toBeNull()
        await expect(assertListRole(dataSource, 'user-2', list.id, 'viewer')).rejects.toMatchObject({ statusCode: 404 })
        await expect(resolveListRole(dataSource, 'user-1', list.id)).resolves.toBe('owner')
    })

    it('共享成员写入函数拒绝 owner 角色', async () => {
        const list = await createList(dataSource, 'user-1', { name: '角色收窄' })
        await expect(addListMember(dataSource, list.id, 'user-2', 'owner' as never)).rejects.toThrow('editor 或 viewer')
    })
})

describe('列表邀请码', () => {
    it('兑换后加入成员，同一邀请码不能重复使用', async () => {
        const list = await createList(dataSource, 'user-1', { name: '邀请' })
        const { invite, code } = await createListInvite(dataSource, 'user-1', list.id, { role: 'editor' })
        expect(invite.role).toBe('editor')
        expect(invite.expiresAt).not.toBeNull()

        await expect(redeemListInvite(dataSource, 'user-2', code)).resolves.toEqual({ listId: list.id, role: 'editor' })
        await expect(resolveListRole(dataSource, 'user-2', list.id)).resolves.toBe('editor')
        await expect(redeemListInvite(dataSource, 'user-3', code)).rejects.toMatchObject({ statusCode: 400 })

        const hashes: Array<{ code_hash: string }> = await dataSource.query(
            'SELECT code_hash FROM list_invites WHERE id = ?',
            [invite.id],
        )
        expect(hashes[0]?.code_hash).toBe(hashInviteCode(code))
        expect(hashes[0]?.code_hash).not.toBe(code)
    })

    it('撤销后不能兑换，已撤销的撤销操作幂等', async () => {
        const list = await createList(dataSource, 'user-1', { name: '撤销' })
        const { invite, code } = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })

        await revokeListInvite(dataSource, 'user-1', list.id, invite.id)
        await expect(revokeListInvite(dataSource, 'user-1', list.id, invite.id)).resolves.toBeUndefined()
        await expect(redeemListInvite(dataSource, 'user-2', code)).rejects.toMatchObject({ statusCode: 400 })
        await expect(resolveListRole(dataSource, 'user-2', list.id)).resolves.toBeNull()
    })

    it('过期邀请码不能兑换', async () => {
        const list = await createList(dataSource, 'user-1', { name: '过期' })
        const { invite, code } = await createListInvite(dataSource, 'user-1', list.id, { role: 'editor' })
        await dataSource.query(
            'UPDATE list_invites SET expires_at = ? WHERE id = ?',
            ['2000-01-01T00:00:00.000Z', invite.id],
        )
        await expect(redeemListInvite(dataSource, 'user-2', code)).rejects.toMatchObject({ statusCode: 400 })
    })

    it('非 owner 不能创建或撤销邀请，owner 不能兑换自己的邀请', async () => {
        const list = await createList(dataSource, 'user-1', { name: '越权' })
        const { code: editorCode } = await createListInvite(dataSource, 'user-1', list.id, { role: 'editor' })
        await redeemListInvite(dataSource, 'user-2', editorCode)

        await expect(createListInvite(dataSource, 'user-2', list.id, { role: 'viewer' })).rejects.toMatchObject({ statusCode: 403 })

        const { invite, code } = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        await expect(revokeListInvite(dataSource, 'user-2', list.id, invite.id)).rejects.toMatchObject({ statusCode: 403 })
        await expect(redeemListInvite(dataSource, 'user-1', code)).rejects.toMatchObject({ statusCode: 400 })

        const invites = await listListInvites(dataSource, 'user-1', list.id)
        expect(invites.map((item) => item.id)).toContain(invite.id)
        await expect(listListInvites(dataSource, 'user-2', list.id)).rejects.toMatchObject({ statusCode: 403 })
    })

    it('已是成员时重复兑换被拒绝', async () => {
        const list = await createList(dataSource, 'user-1', { name: '重复' })
        const first = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        await redeemListInvite(dataSource, 'user-2', first.code)
        const second = await createListInvite(dataSource, 'user-1', list.id, { role: 'editor' })
        await expect(redeemListInvite(dataSource, 'user-2', second.code)).rejects.toMatchObject({ statusCode: 400 })
        await expect(resolveListRole(dataSource, 'user-2', list.id)).resolves.toBe('viewer')
    })

    it('并发兑换同一邀请码只成功一次，返回结构化 400 而不是 500', async () => {
        const list = await createList(dataSource, 'user-1', { name: '并发' })
        const { code } = await createListInvite(dataSource, 'user-1', list.id, { role: 'editor' })

        const results = await Promise.allSettled([
            redeemListInvite(dataSource, 'user-2', code),
            redeemListInvite(dataSource, 'user-3', code),
        ])
        const fulfilled = results.filter((result) => result.status === 'fulfilled')
        const rejected = results.filter((result) => result.status === 'rejected')
        expect(fulfilled).toHaveLength(1)
        expect(rejected).toHaveLength(1)
        const rejectedResult = rejected[0] as PromiseRejectedResult
        expect(rejectedResult.reason).toMatchObject({ statusCode: 400 })

        const invites = await listListInvites(dataSource, 'user-1', list.id)
        expect(invites[0]?.usedAt).not.toBeNull()
    })

    it('同一用户并发兑换两个不同邀请码不会返回 500', async () => {
        const list = await createList(dataSource, 'user-1', { name: '并发不同码' })
        const first = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        const second = await createListInvite(dataSource, 'user-1', list.id, { role: 'editor' })

        const results = await Promise.allSettled([
            redeemListInvite(dataSource, 'user-2', first.code),
            redeemListInvite(dataSource, 'user-2', second.code),
        ])
        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(0)
        await expect(resolveListRole(dataSource, 'user-2', list.id)).resolves.toMatch(/viewer|editor/)
    })

    it('未使用邀请码达到上限后拒绝创建，错误带稳定 code', async () => {
        const list = await createList(dataSource, 'user-1', { name: '上限' })
        for (let index = 0; index < 10; index += 1) {
            await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        }
        await expect(createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' }))
            .rejects.toMatchObject({ statusCode: 400, data: { code: 'invite_limit' } })
    })

    it('邀请列表支持分页，过期 / 已用记录可按保留期清理', async () => {
        const list = await createList(dataSource, 'user-1', { name: '分页' })
        for (let index = 0; index < 3; index += 1) {
            await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        }
        const firstPage = await listListInvites(dataSource, 'user-1', list.id, { limit: 2 })
        const secondPage = await listListInvites(dataSource, 'user-1', list.id, { limit: 2, offset: 2 })
        expect(firstPage).toHaveLength(2)
        expect(secondPage).toHaveLength(1)

        await dataSource.query(
            'UPDATE list_invites SET created_at = ?, used_at = ? WHERE id = ?',
            ['2000-01-01T00:00:00.000Z', '2000-01-02T00:00:00.000Z', firstPage[0]!.id],
        )
        // 40 天前创建、昨天才使用：保留锚点应为使用时间，不清理。
        await dataSource.query(
            'UPDATE list_invites SET created_at = ?, used_at = ? WHERE id = ?',
            ['2000-01-01T00:00:00.000Z', new Date(Date.now() - 24 * 3_600_000).toISOString(), firstPage[1]!.id],
        )
        // 未使用且无过期时间的邀请不清理（为永久邀请码留白）。
        await dataSource.query(
            `INSERT INTO list_invites (id, list_id, code_hash, role, created_by, expires_at, revoked_at, used_at, used_by, created_at, updated_at)
             VALUES ('invite-permanent', ?, 'hash-permanent', 'viewer', 'user-1', NULL, NULL, NULL, NULL, ?, ?)`,
            [list.id, '2000-01-01T00:00:00.000Z', '2000-01-01T00:00:00.000Z'],
        )
        await expect(purgeListInvites(dataSource)).resolves.toBe(1)
        await expect(listListInvites(dataSource, 'user-1', list.id)).resolves.toHaveLength(3)
    })

    it('兑换失败返回稳定 code', async () => {
        const list = await createList(dataSource, 'user-1', { name: '错误码' })
        const { code } = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        await redeemListInvite(dataSource, 'user-2', code)
        await expect(redeemListInvite(dataSource, 'user-3', code))
            .rejects.toMatchObject({ data: { code: 'invite_used' } })
        await expect(redeemListInvite(dataSource, 'user-3', 'invalid-code'))
            .rejects.toMatchObject({ data: { code: 'invite_invalid' } })

        const revoked = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        await revokeListInvite(dataSource, 'user-1', list.id, revoked.invite.id)
        await expect(redeemListInvite(dataSource, 'user-3', revoked.code))
            .rejects.toMatchObject({ data: { code: 'invite_revoked' } })

        const expiring = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        await dataSource.query(
            'UPDATE list_invites SET expires_at = ? WHERE id = ?',
            ['2000-01-01T00:00:00.000Z', expiring.invite.id],
        )
        await expect(redeemListInvite(dataSource, 'user-3', expiring.code))
            .rejects.toMatchObject({ data: { code: 'invite_expired' } })

        const ownCode = await createListInvite(dataSource, 'user-1', list.id, { role: 'viewer' })
        await expect(redeemListInvite(dataSource, 'user-1', ownCode.code))
            .rejects.toMatchObject({ data: { code: 'invite_owner' } })
        await expect(createListInvite(dataSource, 'user-1', list.id, { role: 'viewer', ttlHours: 9999 }))
            .rejects.toMatchObject({ data: { code: 'invite_ttl_invalid' } })
    })

    it('无效邀请码与不存在的列表返回错误', async () => {
        await expect(redeemListInvite(dataSource, 'user-2', 'not-a-real-code')).rejects.toMatchObject({ statusCode: 400 })
        await expect(createListInvite(dataSource, 'user-1', uuidv7(), { role: 'editor' })).rejects.toMatchObject({ statusCode: 404 })
    })
})
