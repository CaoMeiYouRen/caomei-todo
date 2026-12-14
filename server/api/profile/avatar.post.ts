import { auth } from '../../utils/auth'
import { MAX_AVATAR_SIZE, saveAvatar } from '../../services/avatars'
import { requireUser } from '../../utils/session'

/**
 * 上传当前用户头像（multipart，字段名 file）；单个上限 2MB。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const declaredLength = Number(getHeader(event, 'content-length') ?? 0)
    if (Number.isFinite(declaredLength) && declaredLength > MAX_AVATAR_SIZE + 1024 * 1024) {
        throw createError({ statusCode: 400, statusMessage: '头像不能超过 2MB' })
    }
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
