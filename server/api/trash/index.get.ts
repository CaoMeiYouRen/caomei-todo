import { getDataSource } from '../../database'
import { listTrash } from '../../services/trash'
import { requireUser } from '../../utils/session'

/**
 * 回收站：软删除的任务与列表，支持分页。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const query = getQuery(event)
    const rawLimit = typeof query.limit === 'string' ? Number(query.limit) : 20
    const rawOffset = typeof query.offset === 'string' ? Number(query.offset) : 0
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20
    const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0
    const dataSource = await getDataSource()
    return listTrash(dataSource, user.id, limit, offset)
})
