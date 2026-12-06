import { getDataSource } from '../../database'
import { runReminderTick } from '../../services/reminders/tick'
import { assertCronSecret } from '../../utils/cron'

/**
 * 外部 cron 入口：延窗、扫描、claim 与投递提醒。
 */
export default defineEventHandler(async (event) => {
    assertCronSecret(event)
    const dataSource = await getDataSource()
    return runReminderTick(dataSource)
})
