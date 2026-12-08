import { getDataSource } from '../../../../database'
import { createListInvite } from '../../../../services/lists/invites'
import { requireUser } from '../../../../utils/session'
import { readValidatedJson } from '../../../../utils/validate'
import { createListInviteSchema } from '../../../../../shared/validation/lists'

/**
 * 创建一次性邀请码；明文只在本次响应返回。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const input = await readValidatedJson(event, createListInviteSchema)
    const dataSource = await getDataSource()
    return createListInvite(dataSource, user.id, listId, input)
})
