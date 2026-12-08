import { getDataSource } from '../../../database'
import { listListActivity } from '../../../services/lists/activity'
import { requireUser } from '../../../utils/session'

/**
 * 共享列表活动时间线；所有成员可读。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const query = getQuery(event)
    const limit = Number(query.limit ?? 20)
    const offset = Number(query.offset ?? 0)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw createError({ statusCode: 400, statusMessage: 'limit 必须是 1–100 的整数' })
    }
    if (!Number.isInteger(offset) || offset < 0 || offset > 1_000_000) {
        throw createError({ statusCode: 400, statusMessage: 'offset 必须是非负整数' })
    }
    const dataSource = await getDataSource()
    return listListActivity(dataSource, user.id, listId, { limit, offset })
})
