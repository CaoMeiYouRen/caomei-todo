import { getDataSource } from '../../database'
import { listReviewQueue } from '../../services/ai/review'
import { requireUser } from '../../utils/session'

/**
 * 待人工验收队列。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return listReviewQueue(dataSource, user.id)
})
