import { isRegistrationAllowed } from '../utils/auth'

/**
 * 首用户引导状态：登录页据此显示“创建首个账号”入口。
 */
export default defineEventHandler(() => ({
    allowRegistration: isRegistrationAllowed(),
}))
