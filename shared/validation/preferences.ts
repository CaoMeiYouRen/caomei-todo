import { z } from 'zod'
import { WEEK_STARTS } from '../types/preferences'

const optionalBoolean = z.boolean().optional()

/**
 * 常规偏好写入：只接受白名单 key 与类型，未知 key 直接 400。
 * 键名与 `settings.` 前缀的持久化映射见 `server/services/preferences`。
 */
export const userSettingsPatchSchema = z.strictObject({
    addToTop: optionalBoolean,
    pinImportant: optionalBoolean,
    completionSound: optionalBoolean,
    confirmDelete: optionalBoolean,
    shortcutsEnabled: optionalBoolean,
    weekStartsOn: z.enum(WEEK_STARTS).optional(),
})

export type UserSettingsPatch = z.infer<typeof userSettingsPatchSchema>
