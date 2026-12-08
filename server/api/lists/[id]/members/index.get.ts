import { getDataSource } from '../../../../database'
import { listListMembers } from '../../../../services/lists/members'
import { requireUser } from '../../../../utils/session'

/**
 * 列表成员；所有成员可读，用于列表头共享标识与成员面板。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const dataSource = await getDataSource()
    return listListMembers(dataSource, user.id, listId)
})
