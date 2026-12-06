/**
 * 全局登录守卫：除登录页外，未登录一律跳转登录并保留目标地址。
 */
export default defineNuxtRouteMiddleware(async (to) => {
    if (to.path === '/login' || to.path === '/offline') {
        return
    }
    const { user, refreshSession } = useAuth()
    if (!user.value) {
        await refreshSession()
    }
    if (!user.value) {
        return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`, { replace: true })
    }
})
