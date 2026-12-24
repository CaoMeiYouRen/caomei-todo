<template>
    <NuxtLayout>
        <NuxtPage />
    </NuxtLayout>
    <PwaPrompts />
</template>

<script setup lang="ts">
const LOCALE_COOKIE = 'caomei-todo-locale'
const SUPPORTED = ['zh-CN', 'en-US'] as const
type AppLocale = typeof SUPPORTED[number]

const cookie = useCookie<string | null>(LOCALE_COOKIE, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const { locale, setLocale } = useI18n({ useScope: 'global' })
provideLocale({ locale: () => locale.value as 'zh-CN' | 'en-US' })
if (SUPPORTED.includes(cookie.value as AppLocale) && cookie.value !== locale.value) {
    await setLocale(cookie.value as AppLocale)
}

</script>
