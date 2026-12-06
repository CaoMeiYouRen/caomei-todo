import { getDataSource } from '../../database'
import { getList } from '../../services/lists'
import { requireUser } from '../../utils/session'

/**
 * 单个列表详情。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const dataSource = await getDataSource()
    return getList(dataSource, user.id, id)
})
