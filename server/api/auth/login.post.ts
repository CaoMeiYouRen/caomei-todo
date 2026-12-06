import { z } from 'zod'
import { DUMMY_PASSWORD_HASH, verifyPassword } from '../../services/auth/password'
import { authenticate } from '../../services/auth/users'
import { startSession } from '../../utils/session'

const loginSchema = z.object({
    username: z.string().trim().min(1).max(64),
    password: z.string().min(1).max(128),
})

export default defineEventHandler(async (event) => {
    const parsed = loginSchema.safeParse(await readBody(event))
    if (!parsed.success) {
        throw createError({ statusCode: 400, statusMessage: '请求参数无效' })
    }

    const { username, password } = parsed.data
    const user = await authenticate(username, password)
    if (!user) {
        // 用户不存在时也执行一次等价 scrypt，避免通过响应时间枚举用户名。
        await verifyPassword(password, DUMMY_PASSWORD_HASH)
        throw createError({ statusCode: 401, statusMessage: '用户名或密码错误' })
    }

    await startSession(event, user.id)
    return {
        user: {
            id: user.id,
            username: user.username,
        },
    }
})
