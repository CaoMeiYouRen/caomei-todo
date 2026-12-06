import { getDataSource } from '../../../database'
import { skipOccurrence } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'

/**
 * 跳过当前重复 occurrence 并推进到下一次。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return skipOccurrence(dataSource, user.id, id)
})
