import { auth } from '../../utils/auth'
import { deleteAvatar } from '../../services/avatars'
import { requireUser } from '../../utils/session'

/**
 * 移除当前用户头像并清空 user.image。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    await deleteAvatar(user.id)
    await auth.api.updateUser({
        headers: event.headers,
        body: { image: null },
    })
    return { image: null }
})
