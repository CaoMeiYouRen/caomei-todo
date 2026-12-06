import { randomBytes } from 'node:crypto'

/**
 * 生成 UUIDv7：前 48 位为毫秒时间戳，其余为随机位。
 *
 * 不依赖第三方库，满足排序友好与客户端可生成的约束。
 */
export function uuidv7(now = Date.now()): string {
    const bytes = randomBytes(16)
    const timestamp = BigInt(now)
    for (let i = 0; i < 6; i += 1) {
        bytes[i] = Number((timestamp >> BigInt(8 * (5 - i))) & 0xffn)
    }
    // version 7
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70
    // variant RFC 4122
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
    const hex = bytes.toString('hex')
    return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20),
    ].join('-')
}
