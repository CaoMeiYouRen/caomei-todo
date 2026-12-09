import { getDataSource } from '../../database'
import { updateUserSettings } from '../../services/preferences'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { userSettingsPatchSchema } from '../../../shared/validation/preferences'

/**
 * 写入常规偏好；只接受白名单 key，未知 key 返回 400。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const patch = await readValidatedJson(event, userSettingsPatchSchema)
    const dataSource = await getDataSource()
    return { settings: await updateUserSettings(dataSource, user.id, patch) }
})
