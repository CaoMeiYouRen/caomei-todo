import { getDataSource } from '../../../../database'
import { updateListMemberRole } from '../../../../services/lists/members'
import { requireUser } from '../../../../utils/session'
import { readValidatedJson } from '../../../../utils/validate'
import { updateListMemberSchema } from '../../../../../shared/validation/lists'

/**
 * 调整成员角色；仅 owner，且 owner 角色不可变更。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    const memberId = getRouterParam(event, 'userId')
    if (!listId || !memberId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表或成员 ID' })
    }
    const input = await readValidatedJson(event, updateListMemberSchema)
    const dataSource = await getDataSource()
    return updateListMemberRole(dataSource, user.id, listId, memberId, input)
})
