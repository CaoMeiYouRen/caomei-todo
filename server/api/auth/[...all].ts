import { auth } from '../../utils/auth'

/**
 * better-auth 全部端点统一挂载在 /api/auth/*。
 * 客户端 IP 头由 server/plugins/client-ip.ts 在请求入口补齐。
 */
export default defineEventHandler((event) => auth.handler(toWebRequest(event)))
