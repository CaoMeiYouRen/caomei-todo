import { getDataSource } from '../../database'
import { setShareNotifyEnabled } from '../../services/share-notifications'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { shareNotifyPreferenceSchema } from '../../../shared/validation/share-notifications'

/**
 * 开关共享变更通知（5 分钟聚合）。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, shareNotifyPreferenceSchema)
    const dataSource = await getDataSource()
    await setShareNotifyEnabled(dataSource, user.id, input.enabled)
    return { enabled: input.enabled }
})
