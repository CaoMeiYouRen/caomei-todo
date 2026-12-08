export default defineI18nConfig(() => ({
    legacy: false,
    fallbackLocale: 'zh-CN',
    datetimeFormats: {
        'zh-CN': {
            short: { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' },
            artifacts: { year: 'numeric', month: '2-digit', day: '2-digit' },
            monthTitle: { year: 'numeric', month: 'long' },
            dayMonth: { month: 'short', day: 'numeric' },
        },
        'en-US': {
            short: { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
            artifacts: { year: 'numeric', month: 'short', day: 'numeric' },
            monthTitle: { year: 'numeric', month: 'long' },
            dayMonth: { month: 'short', day: 'numeric' },
        },
    },
    numberFormats: {
        'zh-CN': { decimal: { style: 'decimal', maximumFractionDigits: 2 } },
        'en-US': { decimal: { style: 'decimal', maximumFractionDigits: 2 } },
    },
}))
