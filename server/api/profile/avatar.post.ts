import { auth } from '../../utils/auth'
import { saveAvatar, validateAvatarDeclaredLength } from '../../services/avatars'
import { requireUser } from '../../utils/session'

/**
 * 上传当前用户头像（multipart，字段名 file）；上限由 AVATAR_MAX_SIZE_MB 配置（默认 5MB）。
 * 先鉴权再读 body，并要求 Content-Length，避免无上限缓冲。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    validateAvatarDeclaredLength(getHeader(event, 'content-length'))
    const form = await readMultipartFormData(event)
    const file = form?.find((item) => item.name === 'file')
    if (!file) {
        throw createError({ statusCode: 400, statusMessage: '缺少文件' })
    }
    const saved = await saveAvatar(user.id, file.data)
    const version = Date.parse(saved.updatedAt) || Date.now()
    const image = `/api/users/${encodeURIComponent(user.id)}/avatar?v=${version}`
    await auth.api.updateUser({
        headers: event.headers,
        body: { image },
    })
    return { image }
})
