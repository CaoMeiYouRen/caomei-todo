import { describe, expect, it } from 'vitest'
import { changePasswordSchema, profileNameSchema } from '../../../shared/validation/profile'

describe('profile validation', () => {
    it('trims and limits display name', () => {
        expect(profileNameSchema.parse('  Admin  ')).toBe('Admin')
        expect(() => profileNameSchema.parse('   ')).toThrow('昵称不能为空')
        expect(() => profileNameSchema.parse('x'.repeat(51))).toThrow('昵称不能超过 50 个字符')
    })

    it('requires a long enough matching new password', () => {
        expect(() => changePasswordSchema.parse({
            currentPassword: 'old-password',
            newPassword: 'short',
            confirmPassword: 'short',
        })).toThrow('新密码至少 8 个字符')
        expect(() => changePasswordSchema.parse({
            currentPassword: 'old-password',
            newPassword: 'new-password',
            confirmPassword: 'different-password',
        })).toThrow('两次输入的新密码不一致')
        expect(changePasswordSchema.parse({
            currentPassword: 'old-password',
            newPassword: 'new-password',
            confirmPassword: 'new-password',
        }).newPassword).toBe('new-password')
    })
})
