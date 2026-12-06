import { getDataSource } from '../../database'
import { listTags } from '../../services/tags'
import { requireUser } from '../../utils/session'

/**
 * 当前用户的标签及任务数。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return listTags(dataSource, user.id)
})
