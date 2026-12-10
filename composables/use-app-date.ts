import { addDaysKey, hasTimeOfDay, localDateKey } from '~~/shared/utils/dates'

/**
 * locale-aware 日期展示；今天/明天/昨天用语言键，其他日期用 i18n datetime 格式。
 */
export function useAppDate() {
    const { t, d } = useI18n({ useScope: 'global' })

    function dueLabel(dueAt: string | null): string {
        if (!dueAt) {
            return ''
        }
        const date = new Date(dueAt)
        const key = localDateKey(date)
        const today = localDateKey()
        if (key === today) {
            return t('dates.today')
        }
        if (key === addDaysKey(today, 1)) {
            return t('dates.tomorrow')
        }
        if (key === addDaysKey(today, -1)) {
            return t('dates.yesterday')
        }
        return d(date, 'artifacts')
    }

    function dateTime(value: string | null | undefined): string {
        return value ? d(new Date(value), 'short') : t('dates.notSet')
    }

    /**
     * 只有时刻才有意义：日期型到期（本地 00:00）返回空串，避免「今天 · 00:00」。
     */
    function timeOfDay(value: string | null | undefined): string {
        if (!value) {
            return ''
        }
        const date = new Date(value)
        return hasTimeOfDay(date) ? d(date, 'time') : ''
    }

    return { dueLabel, dateTime, timeOfDay }
}
