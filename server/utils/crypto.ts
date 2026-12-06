import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { getEnv } from '../../shared/validation/env'

const ALGORITHM = 'aes-256-gcm'
const VERSION = 'v1'

function encryptionKey(): Buffer {
    const secret = getEnv().ENCRYPTION_KEY
    if (!secret) {
        throw createError({ statusCode: 503, statusMessage: '未配置 ENCRYPTION_KEY' })
    }
    return createHash('sha256').update(secret).digest()
}

/**
 * AES-256-GCM 加密 JSON；格式 v1:iv:tag:cipher，全部 base64。
 */
export function encryptJson(value: unknown): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv)
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return `${VERSION}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

export function decryptJson<T>(payload: string): T {
    const [version, ivBase64, tagBase64, dataBase64] = payload.split(':')
    if (version !== VERSION || !ivBase64 || !tagBase64 || !dataBase64) {
        throw new Error('频道配置密文格式无效')
    }
    const decipher = createDecipheriv(ALGORITHM, encryptionKey(), Buffer.from(ivBase64, 'base64'))
    decipher.setAuthTag(Buffer.from(tagBase64, 'base64'))
    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataBase64, 'base64')),
        decipher.final(),
    ])
    return JSON.parse(decrypted.toString('utf8')) as T
}
