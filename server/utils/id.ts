import { randomBytes } from 'node:crypto'

/**
 * 生成 UUIDv7：前 48 位为毫秒时间戳，其余为随机位。
 *
 * 不依赖第三方库；分两次取时间戳，避免 BigInt 在旧构建目标上的兼容问题。
 */
export function uuidv7(now = Date.now()): string {
    const bytes = randomBytes(16)
    const high = Math.floor(now / 0x100000000)
    bytes[0] = (high >>> 8) & 0xff
    bytes[1] = high & 0xff
    bytes[2] = (now >>> 24) & 0xff
    bytes[3] = (now >>> 16) & 0xff
    bytes[4] = (now >>> 8) & 0xff
    bytes[5] = now & 0xff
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
