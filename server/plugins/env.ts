import { getEnv } from '../../shared/validation/env'

/**
 * 启动期校验环境变量；缺失或非法时让 Nitro 启动失败。
 */
export default defineNitroPlugin(() => {
    getEnv()
})
