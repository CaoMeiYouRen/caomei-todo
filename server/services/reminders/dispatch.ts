import type { DataSource } from 'typeorm'
import { createWebPushDispatcher } from '../push/webpush'
import type { FireDispatcher } from './types'

/**
 * 默认投递器：Web Push；外部通道在 M2.4 接入。
 */
export function createDefaultDispatcher(dataSource: DataSource): FireDispatcher {
    const webPush = createWebPushDispatcher(dataSource)
    return (fire) => webPush(fire)
}
