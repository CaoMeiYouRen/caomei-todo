import path from 'node:path'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        exclude: [
            ...configDefaults.exclude,
            'tests/e2e/**',
            'tests/e2e-sharing/**',
            'tests/integration/**',
            'tests/visual/**',
            // 本地 UI 证据脚本是 Playwright 用例，不能混进 Vitest。
            'artifacts/**',
        ],
    },
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, './'),
        },
    },
    root: path.resolve(import.meta.dirname, './'),
})
