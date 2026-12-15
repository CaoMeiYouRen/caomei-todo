import { ensureClientIpHeader } from '../utils/auth-client-ip'

/**
 * 请求进入时补齐可信客户端 IP 头：已有反向代理写入的 X-Forwarded-For 则保留，
 * 否则用连接地址填充，供 better-auth 限流与 SSR 内部转发使用。
 */
export default defineNitroPlugin((nitroApp) => {
    nitroApp.hooks.hook('request', (event) => {
        const clientIp = event.context.clientAddress
            ?? event.node.req.socket?.remoteAddress
        ensureClientIpHeader(event.headers, clientIp)
    })
})
