import { z } from 'zod'

export const PROFILE_NAME_MAX = 50
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128
export const AVATAR_MAX_SIZE_MB_DEFAULT = 5
export const AVATAR_MAX_SIZE_MB_MIN = 1
export const AVATAR_MAX_SIZE_MB_MAX = 20

export const profileNameSchema = z.string()
    .trim()
    .min(1, '昵称不能为空')
    .max(PROFILE_NAME_MAX, '昵称不能超过 50 个字符')

export const profileUpdateSchema = z.object({
    name: profileNameSchema,
})

export const changePasswordSchema = z.object({
    currentPassword: z.string()
        .min(1, '请输入当前密码')
        .max(PASSWORD_MAX, '密码不能超过 128 个字符'),
    newPassword: z.string()
        .min(PASSWORD_MIN, '新密码至少 8 个字符')
        .max(PASSWORD_MAX, '新密码不能超过 128 个字符'),
    confirmPassword: z.string()
        .min(1, '请再次输入新密码'),
}).refine((value) => value.newPassword === value.confirmPassword, {
    message: '两次输入的新密码不一致',
    path: ['confirmPassword'],
})

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
