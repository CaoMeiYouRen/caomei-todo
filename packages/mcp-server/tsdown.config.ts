import { defineConfig } from 'tsdown'

export default defineConfig({
    entry: {
        index: 'src/index.ts',
        cli: 'src/cli.ts',
    },
    format: ['esm'],
    outExtensions: () => ({ js: '.js' }),
    dts: true,
    clean: true,
    target: 'node22',
    platform: 'node',
})
