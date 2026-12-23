import { PushSubscriptionError } from './errors'

const VAPID_PUBLIC_KEY_LENGTH = 65
const UNCOMPRESSED_POINT_PREFIX = 0x04

/**
 * 解析并校验 VAPID 公钥（base64url 或标准 base64，65 字节未压缩 P-256 点，首字节 0x04）。
 */
export function decodeVapidPublicKey(value: string): Uint8Array {
    const trimmed = value.trim()
    if (!trimmed || !/^[A-Za-z0-9_+/=-]+$/.test(trimmed)) {
        throw new PushSubscriptionError('vapid-invalid')
    }
    const unpadded = trimmed.replace(/[=]+$/, '')
    if (unpadded.length % 4 === 1) {
        throw new PushSubscriptionError('vapid-invalid')
    }
    const padding = '='.repeat((4 - unpadded.length % 4) % 4)
    const base64 = (unpadded + padding).replace(/-/g, '+').replace(/_/g, '/')
    let raw: string
    try {
        raw = atob(base64)
    } catch {
        throw new PushSubscriptionError('vapid-invalid')
    }
    if (raw.length !== VAPID_PUBLIC_KEY_LENGTH) {
        throw new PushSubscriptionError('vapid-invalid')
    }
    const bytes = new Uint8Array(raw.length)
    for (let index = 0; index < raw.length; index += 1) {
        bytes[index] = raw.charCodeAt(index)
    }
    if (bytes[0] !== UNCOMPRESSED_POINT_PREFIX) {
        throw new PushSubscriptionError('vapid-invalid')
    }
    return bytes
}

export function toApplicationServerKey(value: string): ArrayBuffer {
    const bytes = decodeVapidPublicKey(value)
    const buffer = new ArrayBuffer(bytes.length)
    new Uint8Array(buffer).set(bytes)
    return buffer
}
