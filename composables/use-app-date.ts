import { addDaysKey, localDateKey } from '~~/shared/utils/dates'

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

    return { dueLabel, dateTime }
}
