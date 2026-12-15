/**
 * 无 X-Forwarded-For 时（如直接访问容器端口或 SSR 内部请求）用连接地址补齐，
 * 避免 better-auth 在 production 无法解析客户端 IP 并退回共享限流桶。
 */
export function ensureClientIpHeader(headers: Headers, clientIp: string | null | undefined): void {
    if (headers.get('x-forwarded-for')?.trim() || !clientIp?.trim()) {
        return
    }
    headers.set('x-forwarded-for', clientIp.trim())
}
