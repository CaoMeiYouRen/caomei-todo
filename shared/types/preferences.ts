export type WeekStart = 'monday' | 'sunday'

export interface UserSettings {
    /** 新任务插入未完成任务顶部；关闭时插到底部。 */
    addToTop: boolean
    /** 重要任务置顶。 */
    pinImportant: boolean
    /** 完成任务时播放短音。 */
    completionSound: boolean
    /** 删除任务前二次确认；删除列表 / 分组仍始终确认。 */
    confirmDelete: boolean
    /** 全局快捷键总开关。 */
    shortcutsEnabled: boolean
    /** 日历周开始日。 */
    weekStartsOn: WeekStart
}

export const WEEK_STARTS: readonly WeekStart[] = ['monday', 'sunday']

export const DEFAULT_USER_SETTINGS: UserSettings = {
    addToTop: true,
    pinImportant: false,
    completionSound: false,
    confirmDelete: true,
    shortcutsEnabled: true,
    weekStartsOn: 'monday',
}
