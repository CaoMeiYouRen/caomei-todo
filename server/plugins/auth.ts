import { getMigrations } from 'better-auth/db/migration'
import { auth } from '../utils/auth'

/**
 * 启动期应用 better-auth schema。
 *
 * 仅内置 Kysely 适配器（node:sqlite）支持；生产与本地预览共用同一路径。
 */
export default defineNitroPlugin(async () => {
    const { runMigrations } = await getMigrations(auth.options)
    await runMigrations()
})
