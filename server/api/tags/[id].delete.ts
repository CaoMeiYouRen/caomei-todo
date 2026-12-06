import { getDataSource } from '../../database'
import { deleteTag } from '../../services/tags'
import { requireUser } from '../../utils/session'

/**
 * 软删除标签；任务关联保留。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少标签 ID' })
    }
    const dataSource = await getDataSource()
    await deleteTag(dataSource, user.id, id)
    return { ok: true }
})
