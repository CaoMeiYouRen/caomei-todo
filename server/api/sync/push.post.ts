import { getDataSource } from '../../database'
import { pushOps } from '../../services/sync'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { syncPushSchema } from '../../../shared/validation/sync'

/**
 * 推送离线 / 幂等操作；同一 opId 只执行一次。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, syncPushSchema)
    const dataSource = await getDataSource()
    return { results: await pushOps(dataSource, user.id, input.ops) }
})
