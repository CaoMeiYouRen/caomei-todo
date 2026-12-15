import { avatarMaxSizeBytes, avatarMaxSizeMb } from '../../services/avatars'
import { requireUser } from '../../utils/session'

/**
 * 当前实例的头像上传限制；前端据此显示提示与做客户端预校验。
 */
export default defineEventHandler(async (event) => {
    await requireUser(event)
    return {
        maxSizeBytes: avatarMaxSizeBytes(),
        maxSizeMb: avatarMaxSizeMb(),
    }
})
