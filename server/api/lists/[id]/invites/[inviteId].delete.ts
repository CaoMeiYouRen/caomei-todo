import { getDataSource } from '../../../../database'
import { revokeListInvite } from '../../../../services/lists/invites'
import { requireUser } from '../../../../utils/session'

/**
 * 撤销未使用的邀请码；仅 owner。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    const inviteId = getRouterParam(event, 'inviteId')
    if (!listId || !inviteId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表或邀请 ID' })
    }
    const dataSource = await getDataSource()
    await revokeListInvite(dataSource, user.id, listId, inviteId)
    return { ok: true }
})
