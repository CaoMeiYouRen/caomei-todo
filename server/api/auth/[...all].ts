import { auth } from '../../utils/auth'

/**
 * better-auth 全部端点统一挂载在 /api/auth/*。
 */
export default defineEventHandler((event) => auth.handler(toWebRequest(event)))
