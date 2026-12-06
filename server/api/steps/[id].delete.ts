import { getDataSource } from '../../database'
import { deleteStep } from '../../services/tasks'
import { requireUser } from '../../utils/session'

/**
 * 软删除步骤。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少步骤 ID' })
    }
    const dataSource = await getDataSource()
    await deleteStep(dataSource, user.id, id)
    return { ok: true }
})
