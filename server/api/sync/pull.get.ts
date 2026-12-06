import { getDataSource } from '../../database'
import { pullChanges } from '../../services/sync'
import { requireUser } from '../../utils/session'

/**
 * 增量拉取变更；cursor 为上次拉到的最大 seq。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const query = getQuery(event)
    const rawCursor = typeof query.cursor === 'string' ? Number(query.cursor) : 0
    const rawLimit = typeof query.limit === 'string' ? Number(query.limit) : 500
    const cursor = Number.isInteger(rawCursor) && rawCursor >= 0 ? rawCursor : 0
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 500
    const dataSource = await getDataSource()
    return pullChanges(dataSource, user.id, cursor, limit)
})
