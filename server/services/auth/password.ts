import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

function scryptAsync(password: string, salt: Buffer, keylen: number, options: ScryptOptions): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(password, salt, keylen, options, (error, derived) => {
            if (error) {
                reject(error)
                return
            }
            resolve(derived)
        })
    })
}
const KEY_LENGTH = 64
const N = 16384
const R = 8
const P = 1
const SALT_LENGTH = 16

/**
 * 使用 scrypt 生成密码哈希。存储格式：scrypt$N$r$p$saltHex$hashHex。
 */
export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH)
    const derived = await scryptAsync(password, salt, KEY_LENGTH, { N, r: R, p: P }) as Buffer
    return ['scrypt', N, R, P, salt.toString('hex'), derived.toString('hex')].join('$')
}

/**
 * 校验密码；格式非法或哈希不匹配返回 false，不抛异常。
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
    const parts = stored.split('$')
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
        return false
    }
    const [, n, r, p, saltHex, hashHex] = parts
    if (!saltHex || !hashHex) {
        return false
    }
    const salt = Buffer.from(saltHex, 'hex')
    const expected = Buffer.from(hashHex, 'hex')
    if (salt.length === 0 || expected.length !== KEY_LENGTH) {
        return false
    }
    const derived = await scryptAsync(password, salt, expected.length, {
        N: Number(n),
        r: Number(r),
        p: Number(p),
    }) as Buffer
    return timingSafeEqual(derived, expected)
}

/**
 * 登录时用户不存在也执行一次等价校验，避免通过响应时间枚举用户名。
 */
export const DUMMY_PASSWORD_HASH = 'scrypt$16384$8$1$00000000000000000000000000000000$00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'
