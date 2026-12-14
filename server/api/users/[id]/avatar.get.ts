import { readAvatar } from '../../../services/avatars'
import { requireUser } from '../../../utils/session'

/**
 * 读取已登录用户可访问的头像；文件名由用户 ID 推导，越界或缺失返回 404。
 */
export default defineEventHandler(async (event) => {
    await requireUser(event)
    const userId = getRouterParam(event, 'id')
    if (!userId) {
        throw createError({ statusCode: 400, statusMessage: '缺少用户 ID' })
    }
    const avatar = await readAvatar(userId)
    if (!avatar) {
        throw createError({ statusCode: 404, statusMessage: '头像不存在' })
    }
    setHeader(event, 'Content-Type', avatar.mime)
    setHeader(event, 'X-Content-Type-Options', 'nosniff')
    setHeader(event, 'Cache-Control', 'private, max-age=300')
    return avatar.buffer
})
