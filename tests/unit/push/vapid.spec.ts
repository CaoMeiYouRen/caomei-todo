import { describe, expect, it } from 'vitest'
import { PushSubscriptionError } from '../../../shared/push/errors'
import { decodeVapidPublicKey, toApplicationServerKey } from '../../../shared/push/vapid'

function validKeyBytes(): Uint8Array {
    return Uint8Array.from({ length: 65 }, (_, index) => (index === 0 ? 0x04 : index))
}

describe('VAPID 公钥解析', () => {
    it('接受 65 字节未压缩公钥（base64url 无填充/带填充/标准 base64）', () => {
        const bytes = validKeyBytes()
        const base64url = Buffer.from(bytes).toString('base64url')
        const padded = Buffer.from(bytes).toString('base64')
        expect(decodeVapidPublicKey(base64url)).toEqual(bytes)
        expect(decodeVapidPublicKey(`${base64url}=`.slice(0, 88))).toEqual(bytes)
        expect(decodeVapidPublicKey(padded)).toEqual(bytes)
        const buffer = toApplicationServerKey(base64url)
        expect(new Uint8Array(buffer)).toEqual(bytes)
        expect(buffer.byteLength).toBe(65)
    })

    it('拒绝空值、非法字符、错误长度与错误前缀', () => {
        const invalid = [
            '',
            'not-base64***',
            Buffer.from(new Uint8Array(32).fill(1)).toString('base64url'),
            Buffer.from(validKeyBytes().map((value, index) => (index === 0 ? 0x03 : value))).toString('base64url'),
        ]
        for (const value of invalid) {
            let error: unknown
            try {
                decodeVapidPublicKey(value)
            } catch (caught) {
                error = caught
            }
            expect(error).toBeInstanceOf(PushSubscriptionError)
            expect((error as PushSubscriptionError).code).toBe('vapid-invalid')
        }
    })
})
