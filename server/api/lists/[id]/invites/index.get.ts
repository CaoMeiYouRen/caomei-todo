import { getDataSource } from '../../../../database'
import { listListInvites } from '../../../../services/lists/invites'
import { requireUser } from '../../../../utils/session'

/**
 * 邀请码元数据；仅 owner。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const query = getQuery(event)
    const limit = Number(query.limit ?? 50)
    const offset = Number(query.offset ?? 0)
    const dataSource = await getDataSource()
    return listListInvites(dataSource, user.id, listId, {
        limit: Number.isFinite(limit) ? limit : 50,
        offset: Number.isFinite(offset) ? offset : 0,
    })
})
