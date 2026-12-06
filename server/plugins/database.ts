import { getDataSource } from '../database'

/**
 * 启动期初始化数据库并执行 migration。
 */
export default defineNitroPlugin(async () => {
    await getDataSource()
})
