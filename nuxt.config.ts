// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
    compatibilityDate: '2025-03-15',
    devtools: { enabled: process.env.NUXT_DEVTOOLS === 'true' },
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
    css: ['~/assets/styles/main.scss'],
    app: {
        head: {
            htmlAttrs: { lang: 'zh-CN' },
            viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
            script: [
                {
                    innerHTML: `(function(){try{var m=localStorage.getItem('caomei-todo-theme')||'auto';var d=m==='dark'||(m==='auto'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})()`,
                },
            ],
        },
    },
    eslint: {
        config: {
            standalone: false,
        },
    },
})
