import { getDataSource } from '../../database'
import { listAuditForOwner } from '../../services/ai/audit'
import { requireUser } from '../../utils/session'

/**
 * 当前用户可查看自己 agent 的审计记录。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const raw = getQuery(event).limit
    const limit = typeof raw === 'string' && Number.isFinite(Number(raw)) ? Number(raw) : 100
    const dataSource = await getDataSource()
    return listAuditForOwner(dataSource, user.id, limit)
})
