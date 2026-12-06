import type { DataSource } from 'typeorm'
import { createExternalDispatcher } from '../push/external'
import { createWebPushDispatcher } from '../push/webpush'
import type { FireDispatcher } from './types'

/**
 * 默认投递器：Web Push 与外部通道按 fire.channel 分流。
 */
export function createDefaultDispatcher(dataSource: DataSource): FireDispatcher {
    const webPush = createWebPushDispatcher(dataSource)
    const external = createExternalDispatcher(dataSource)
    return (fire) => fire.channel === 'webpush' ? webPush(fire) : external(fire)
}
