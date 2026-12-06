import { createAuthClient } from 'better-auth/vue'

/**
 * better-auth 浏览器客户端；默认使用同源 /api/auth。
 */
export const authClient = createAuthClient()
