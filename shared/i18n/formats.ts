export const DATETIME_FORMATS = {
    'zh-CN': {
        short: { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' },
        artifacts: { year: 'numeric', month: '2-digit', day: '2-digit' },
        time: { hour: '2-digit', minute: '2-digit' },
        monthTitle: { year: 'numeric', month: 'long' },
        dayMonth: { month: 'short', day: 'numeric' },
    },
    'en-US': {
        short: { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
        artifacts: { year: 'numeric', month: 'short', day: 'numeric' },
        time: { hour: 'numeric', minute: '2-digit' },
        monthTitle: { year: 'numeric', month: 'long' },
        dayMonth: { month: 'short', day: 'numeric' },
    },
} as const

export const NUMBER_FORMATS = {
    'zh-CN': { decimal: { style: 'decimal' as const, maximumFractionDigits: 2 } },
    'en-US': { decimal: { style: 'decimal' as const, maximumFractionDigits: 2 } },
} as const
