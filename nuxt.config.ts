// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
    compatibilityDate: '2025-03-15',
    devtools: { enabled: true },
    modules: [
        '@nuxt/eslint',
        '@pinia/nuxt',
        '@vite-pwa/nuxt',
        'caomei-ui/nuxt',
    ],
    caomeiUI: {
        prefix: 'Caomei',
        darkMode: 'class',
        injectStyles: true,
        theme: {
            primary: '#2563eb',
        },
    },
    pwa: {
        registerType: 'autoUpdate',
        manifest: false,
    },
    eslint: {
        config: {
            standalone: false,
        },
    },
})
