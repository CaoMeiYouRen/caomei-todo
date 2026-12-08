import { getDataSource } from '../../../../database'
import { removeListMember } from '../../../../services/lists/members'
import { requireUser } from '../../../../utils/session'

/**
 * 移除成员；owner 不可移除，软删除可重新邀请。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    const memberId = getRouterParam(event, 'userId')
    if (!listId || !memberId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表或成员 ID' })
    }
    const dataSource = await getDataSource()
    await removeListMember(dataSource, user.id, listId, memberId)
    return { ok: true }
})
