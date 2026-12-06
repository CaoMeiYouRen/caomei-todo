import { getDataSource } from '../../database'
import { deleteList } from '../../services/lists'
import { requireUser } from '../../utils/session'

/**
 * 软删除列表；任务保留，可通过恢复接口找回。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const dataSource = await getDataSource()
    await deleteList(dataSource, user.id, id)
    return { ok: true }
})
