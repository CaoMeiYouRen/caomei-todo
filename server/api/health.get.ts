import { getDataSource } from '../database'
import { getLastTickAt } from '../services/reminders/tick'

/**
 * 健康检查：应用存活 + 数据库可查询。
 *
 * 不返回数据库路径、版本或堆栈。
 */
export default defineEventHandler(async (event) => {
    try {
        const dataSource = await getDataSource()
        await dataSource.query('SELECT 1')
        return {
            status: 'ok',
            db: 'up',
            lastTickAt: getLastTickAt(),
        }
    } catch {
        setResponseStatus(event, 503)
        return {
            status: 'degraded',
            db: 'down',
        }
    }
})
