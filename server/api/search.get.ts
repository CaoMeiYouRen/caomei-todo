import { getDataSource } from '../database'
import { search } from '../services/search'
import { requireUser } from '../utils/session'

/**
 * 搜索任务与列表；q 为空返回空结果。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const query = getQuery(event)
    const raw = typeof query.q === 'string' ? query.q : ''
    if (raw.length > 200) {
        throw createError({ statusCode: 400, statusMessage: '搜索词最多 200 个字符' })
    }
    const includeCompleted = query.includeCompleted === 'true'
    const dataSource = await getDataSource()
    return search(dataSource, user.id, raw, includeCompleted)
})
