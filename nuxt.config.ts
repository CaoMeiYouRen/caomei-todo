// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
    compatibilityDate: '2025-03-15',
    devtools: { enabled: process.env.NUXT_DEVTOOLS === 'true' },
    modules: [
        '@nuxt/eslint',
        '@pinia/nuxt',
        '@vite-pwa/nuxt',
        'caomei-ui/nuxt',
        '@nuxtjs/i18n',
    ],
    i18n: {
        strategy: 'no_prefix',
        defaultLocale: 'zh-CN',
        locales: [
            { code: 'zh-CN', name: '简体中文', file: 'zh-CN.json' },
            { code: 'en-US', name: 'English', file: 'en-US.json' },
        ],
        detectBrowserLanguage: false,
        vueI18n: './i18n.config.ts',
    },
    caomeiUI: {
        prefix: 'Caomei',
        darkMode: 'class',
        injectStyles: true,
        theme: {
            primary: '#c1121f',
            'primary-foreground': '#fff',
            'primary-solid': '#c8102e',
            '--caomei-color-primary-text': '#c1121f',
        },
    },
    pwa: {
        registerType: 'autoUpdate',
        injectRegister: 'script',
        manifest: {
            name: 'caomei-todo',
            short_name: 'caomei-todo',
            description: '自己拥有的个人任务管理器：Microsoft To Do 的精神续作 + AI 原生。',
            lang: 'zh-CN',
            start_url: '/',
            scope: '/',
            display: 'standalone',
            background_color: '#f7efe3',
            theme_color: '#c1121f',
            categories: ['productivity'],
            icons: [
                { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
                { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
                { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
            ],
            shortcuts: [
                { name: '我的一天', short_name: '我的一天', url: '/', icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }] },
                { name: '添加任务', short_name: '添加', url: '/?add=1', icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }] },
            ],
        },
        generateSW: {
            clientsClaim: true,
            skipWaiting: true,
            navigateFallback: undefined,
            globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
            cleanupOutdatedCaches: true,
            cleanURLs: false,
            runtimeCaching: [
                {
                    urlPattern: ({ request }) => request.mode === 'navigate',
                    handler: 'NetworkFirst',
                    options: {
                        cacheName: 'pages',
                        networkTimeoutSeconds: 3,
                        expiration: { maxEntries: 20 },
                        precacheFallback: { fallbackURL: '/offline' },
                    },
                },
            ],
        },
    },
    css: ['~/assets/styles/main.scss'],
    app: {
        head: {
            viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
            meta: [
                { name: 'theme-color', content: '#c1121f', media: '(prefers-color-scheme: light)' },
                { name: 'theme-color', content: '#0e1013', media: '(prefers-color-scheme: dark)' },
            ],
            link: [
                { rel: 'manifest', href: '/manifest.webmanifest' },
                { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
                { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
                { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
                { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' },
            ],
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
