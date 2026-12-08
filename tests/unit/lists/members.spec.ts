import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList } from '../../../server/services/lists'
import { createListInvite, listListInvites, redeemListInvite } from '../../../server/services/lists/invites'
import { listListMembers, removeListMember, updateListMemberRole } from '../../../server/services/lists/members'

let dataSource: DataSource

async function seedUser(id: string): Promise<void> {
    await dataSource.query('INSERT INTO "user" ("id", "email") VALUES (?, ?)', [id, `${id}@example.test`])
}

async function share(listId: string, role: 'editor' | 'viewer', userId: string): Promise<void> {
    const { code } = await createListInvite(dataSource, 'owner', listId, { role })
    await redeemListInvite(dataSource, userId, code)
}

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL, "name" text, "email" text)')
    await dataSource.runMigrations()
    await seedUser('owner')
    await seedUser('editor')
    await seedUser('viewer')
    await seedUser('outsider')
})

afterEach(async () => {
    await dataSource.destroy()
})

describe('列表成员管理', () => {
    it('成员可读成员列表，非成员 404；owner 在前', async () => {
        const list = await createList(dataSource, 'owner', { name: '成员' })
        await share(list.id, 'editor', 'editor')
        await share(list.id, 'viewer', 'viewer')

        const members = await listListMembers(dataSource, 'viewer', list.id)
        expect(members.map((member) => member.userId)).toEqual(['owner', 'editor', 'viewer'])
        expect(members[0]?.role).toBe('owner')

        await expect(listListMembers(dataSource, 'outsider', list.id)).rejects.toMatchObject({ statusCode: 404 })
    })

    it('仅 owner 可调整角色与移除成员，owner 不可被修改或移除', async () => {
        const list = await createList(dataSource, 'owner', { name: '管理' })
        await share(list.id, 'editor', 'editor')

        await expect(updateListMemberRole(dataSource, 'editor', list.id, 'editor', { role: 'viewer' }))
            .rejects.toMatchObject({ statusCode: 403 })
        await expect(removeListMember(dataSource, 'editor', list.id, 'editor'))
            .rejects.toMatchObject({ statusCode: 403 })

        const updated = await updateListMemberRole(dataSource, 'owner', list.id, 'editor', { role: 'viewer' })
        expect(updated.role).toBe('viewer')
        await expect(updateListMemberRole(dataSource, 'owner', list.id, 'owner', { role: 'viewer' }))
            .rejects.toMatchObject({ statusCode: 400 })
        await expect(removeListMember(dataSource, 'owner', list.id, 'owner'))
            .rejects.toMatchObject({ statusCode: 400 })

        await expect(removeListMember(dataSource, 'owner', list.id, 'editor')).resolves.toBeUndefined()
        const members = await listListMembers(dataSource, 'owner', list.id)
        expect(members.map((member) => member.userId)).toEqual(['owner'])
    })

    it('viewer 看不到成员邮箱，owner 可见；成员变更写审计', async () => {
        const list = await createList(dataSource, 'owner', { name: 'PII' })
        await share(list.id, 'viewer', 'viewer')

        const ownerView = await listListMembers(dataSource, 'owner', list.id)
        expect(ownerView.find((member) => member.userId === 'viewer')?.email).toBe('viewer@example.test')
        const viewerView = await listListMembers(dataSource, 'viewer', list.id)
        expect(viewerView.find((member) => member.userId === 'owner')?.email).toBeNull()
        expect(viewerView.find((member) => member.userId === 'viewer')?.email).toBeNull()

        await updateListMemberRole(dataSource, 'owner', list.id, 'viewer', { role: 'editor' })
        await removeListMember(dataSource, 'owner', list.id, 'viewer')
        const audits: Array<{ action: string }> = await dataSource.query(
            'SELECT action FROM audit_log WHERE entity = ? AND entity_id = ? ORDER BY at ASC',
            ['list', list.id],
        )
        expect(audits.map((row) => row.action)).toEqual(expect.arrayContaining(['list_member_update', 'list_member_remove']))
    })

    it('移除后可重新邀请并恢复角色', async () => {
        const list = await createList(dataSource, 'owner', { name: '复活' })
        await share(list.id, 'viewer', 'viewer')
        await removeListMember(dataSource, 'owner', list.id, 'viewer')

        const { code } = await createListInvite(dataSource, 'owner', list.id, { role: 'editor' })
        await redeemListInvite(dataSource, 'viewer', code)
        const members = await listListMembers(dataSource, 'owner', list.id)
        expect(members.find((member) => member.userId === 'viewer')?.role).toBe('editor')
    })

    it('邀请码列表仅 owner 可见', async () => {
        const list = await createList(dataSource, 'owner', { name: '邀请' })
        await share(list.id, 'editor', 'editor')
        await createListInvite(dataSource, 'owner', list.id, { role: 'viewer' })

        await expect(listListInvites(dataSource, 'owner', list.id)).resolves.toHaveLength(2)
        await expect(listListInvites(dataSource, 'editor', list.id)).rejects.toMatchObject({ statusCode: 403 })
    })
})
