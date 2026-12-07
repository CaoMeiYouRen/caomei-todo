import { getDataSource } from '../../database'
import { listAgents } from '../../services/agents'
import { requireUser } from '../../utils/session'

/**
 * 当前用户的 agent 列表；只返回未删除记录。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return listAgents(dataSource, user.id)
})
