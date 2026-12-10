import path from 'node:path'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        exclude: [...configDefaults.exclude, 'tests/e2e/**', 'tests/e2e-sharing/**', 'tests/integration/**', 'tests/visual/**'],
    },
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, './'),
        },
    },
    root: path.resolve(import.meta.dirname, './'),
})
