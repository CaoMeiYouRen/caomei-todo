import { getDataSource } from '../../database'
import { deleteListGroup } from '../../services/lists'
import { requireUser } from '../../utils/session'

/**
 * 删除分组；组内列表回到未分组区。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少分组 ID' })
    }
    const dataSource = await getDataSource()
    await deleteListGroup(dataSource, user.id, id)
    return { ok: true }
})
