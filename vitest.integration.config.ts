import path from 'node:path'
import { defineConfig } from 'vitest/config'

/**
 * 集成层：真实 HTTP + 真实进程 + 磁盘 SQLite。
 *
 * 前置：`pnpm build`（缺产物时 globalSetup 直接给出提示并失败）。
 * 用例串行执行，因为共用同一个应用进程与数据目录。
 */
export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        include: ['tests/integration/**/*.spec.ts'],
        globalSetup: ['tests/integration/global-setup.ts'],
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 120_000,
    },
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, './'),
        },
    },
    root: path.resolve(import.meta.dirname, './'),
})
