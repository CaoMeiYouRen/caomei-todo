import { DATETIME_FORMATS, NUMBER_FORMATS } from '../shared/i18n/formats'

export default defineI18nConfig(() => ({
    legacy: false,
    fallbackLocale: 'zh-CN',
    datetimeFormats: DATETIME_FORMATS,
    numberFormats: NUMBER_FORMATS,
}))
