import { getDataSource } from '../../database'
import { listLists } from '../../services/lists'
import { requireUser } from '../../utils/session'

/**
 * 列表与分组快照；首次访问自动创建默认列表。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return listLists(dataSource, user.id)
})
