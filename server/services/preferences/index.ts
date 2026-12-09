import type { DataSource } from 'typeorm'
import { DEFAULT_USER_SETTINGS, type UserSettings, type WeekStart } from '../../../shared/types/preferences'
import type { UserSettingsPatch } from '../../../shared/validation/preferences'

/**
 * 常规偏好统一以 `settings.` 前缀存入 `user_preferences`；
 * `share_notifications` 等既有键保持原样，互不覆盖。
 */
export const SETTING_KEYS: Readonly<Record<keyof UserSettings, string>> = {
    addToTop: 'settings.addToTop',
    pinImportant: 'settings.pinImportant',
    completionSound: 'settings.completionSound',
    confirmDelete: 'settings.confirmDelete',
    shortcutsEnabled: 'settings.shortcutsEnabled',
    weekStartsOn: 'settings.weekStartsOn',
}

const SETTING_ENTRIES = Object.entries(SETTING_KEYS) as Array<[keyof UserSettings, string]>

interface PreferenceRow {
    key: string
    value: string
}

function nowIso(): string {
    return new Date().toISOString()
}

function isWeekStart(value: string): value is WeekStart {
    return value === 'monday' || value === 'sunday'
}

function parseSetting(name: keyof UserSettings, value: string): boolean | WeekStart | undefined {
    if (name === 'weekStartsOn') {
        return isWeekStart(value) ? value : undefined
    }
    if (value === '1') {
        return true
    }
    if (value === '0') {
        return false
    }
    return undefined
}

function serializeSetting(value: boolean | WeekStart): string {
    if (typeof value === 'boolean') {
        return value ? '1' : '0'
    }
    return value
}

/**
 * 读取用户常规偏好；缺失或非法值回退默认值。
 */
export async function getUserSettings(dataSource: DataSource, userId: string): Promise<UserSettings> {
    const keys = SETTING_ENTRIES.map(([, key]) => key)
    const rows: PreferenceRow[] = await dataSource.query(
        `SELECT key, value FROM user_preferences
         WHERE user_id = ? AND key IN (${keys.map(() => '?').join(', ')})`,
        [userId, ...keys],
    )
    const values = new Map(rows.map((row) => [row.key, row.value]))
    const settings: UserSettings = { ...DEFAULT_USER_SETTINGS }
    for (const [name, key] of SETTING_ENTRIES) {
        const raw = values.get(key)
        if (raw === undefined) {
            continue
        }
        const parsed = parseSetting(name, raw)
        if (parsed !== undefined) {
            Object.assign(settings, { [name]: parsed })
        }
    }
    return settings
}

interface Queryable {
    query: (sql: string, parameters?: unknown[]) => Promise<unknown>
}

function isUniqueViolation(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error)
    return /UNIQUE constraint failed|SQLITE_CONSTRAINT_UNIQUE|duplicate key value/i.test(message)
}

/**
 * 单键 upsert：先 UPDATE，缺行再 INSERT；只有唯一键冲突才回退 UPDATE，
 * 其他写入错误直接抛出，避免“返回 200 但没写入”。
 */
async function writeSetting(queryable: Queryable, userId: string, key: string, value: string): Promise<void> {
    const now = nowIso()
    const updated = await queryable.query(
        `UPDATE user_preferences SET value = ?, updated_at = ?
         WHERE user_id = ? AND key = ?
         RETURNING user_id`,
        [value, now, userId, key],
    ) as Array<{ user_id: string }>
    if (updated[0]) {
        return
    }
    try {
        await queryable.query(
            'INSERT INTO user_preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)',
            [userId, key, value, now],
        )
    } catch (error) {
        if (!isUniqueViolation(error)) {
            throw error
        }
        await queryable.query(
            'UPDATE user_preferences SET value = ?, updated_at = ? WHERE user_id = ? AND key = ?',
            [value, now, userId, key],
        )
    }
}

/**
 * 写入常规偏好，只更新传入的 key，返回合并后的完整设置。
 */
export async function updateUserSettings(
    dataSource: DataSource,
    userId: string,
    patch: UserSettingsPatch,
): Promise<UserSettings> {
    const entries = Object.entries(patch) as Array<[keyof UserSettings, boolean | WeekStart]>
    // 多键写入放在同一事务内，任一 key 失败整体回滚，避免半写入。
    await dataSource.transaction(async (manager) => {
        for (const [name, value] of entries) {
            const key = SETTING_KEYS[name]
            if (!key || value === undefined) {
                continue
            }
            await writeSetting(manager, userId, key, serializeSetting(value))
        }
    })
    return getUserSettings(dataSource, userId)
}

export interface TaskInsertPosition {
    /** 新任务插入列表顶部；关闭时插入底部。 */
    addToTop: boolean
}

/**
 * 供任务创建读取的插入位置偏好；只查询一次，避免每次创建拉全部设置。
 */
export async function getTaskInsertPosition(
    dataSource: DataSource,
    userId: string,
): Promise<TaskInsertPosition> {
    const rows: Array<{ value: string }> = await dataSource.query(
        'SELECT value FROM user_preferences WHERE user_id = ? AND key = ?',
        [userId, SETTING_KEYS.addToTop],
    )
    return { addToTop: rows[0] ? rows[0].value !== '0' : DEFAULT_USER_SETTINGS.addToTop }
}
