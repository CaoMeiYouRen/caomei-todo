import { getDataSource } from '../../../database'
import { restoreList } from '../../../services/lists'
import { requireUser } from '../../../utils/session'

/**
 * 恢复软删除的列表。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const dataSource = await getDataSource()
    return restoreList(dataSource, user.id, id)
})
