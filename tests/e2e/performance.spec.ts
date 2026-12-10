import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

/**
 * 滚动 p95 预算：本机 120ms；共享 CI runner 抖动更大，用 E2E_PERF_P95_BUDGET_MS 覆盖。
 */
const scrollP95BudgetMs = Number(process.env.E2E_PERF_P95_BUDGET_MS ?? 120)

test('1000 条任务首屏与滚动基准', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '性能基准只在 Chromium 运行')
    test.setTimeout(180_000)

    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 性能 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        for (let start = 0; start < 1000; start += 25) {
            await Promise.all(Array.from({ length: 25 }, (_, offset) => page.request.post(`/api/lists/${listId}/tasks`, {
                data: { title: `性能任务 ${start + offset + 1}` },
            })))
        }

        const startedAt = Date.now()
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(`/lists/${listId}`)
        await expect(page.locator('.task-item')).toHaveCount(1000, { timeout: 30_000 })
        const firstScreenMs = Date.now() - startedAt

        const scrollFrames = await page.evaluate(async () => {
            const frames: number[] = []
            let last = performance.now()
            for (let step = 0; step < 12; step += 1) {
                window.scrollBy(0, 600)
                // eslint-disable-next-line no-loop-func
                await new Promise<void>((done) => {
                    requestAnimationFrame(() => {
                        const now = performance.now()
                        frames.push(now - last)
                        last = now
                        done()
                    })
                })
            }
            return frames
        })
        const sortedFrames = [...scrollFrames].sort((left, right) => left - right)
        const scrollP95Ms = sortedFrames[Math.floor(sortedFrames.length * 0.95)] ?? 0
        const heapUsedMb = await page.evaluate(() => {
            const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
            return memory ? memory.usedJSHeapSize / 1024 / 1024 : 0
        })

        const result = {
            rows: 1000,
            firstScreenMs,
            scrollAvgMs: Number((scrollFrames.reduce((sum, value) => sum + value, 0) / scrollFrames.length).toFixed(1)),
            scrollP95Ms: Number(scrollP95Ms.toFixed(1)),
            heapUsedMb: Number(heapUsedMb.toFixed(1)),
            generatedAt: new Date().toISOString(),
        }
        const directory = resolve(process.cwd(), 'artifacts/benchmarks')
        mkdirSync(directory, { recursive: true })
        writeFileSync(resolve(directory, 'tasks-1000-client.json'), JSON.stringify(result, null, 2))
        console.info('BENCHMARK', JSON.stringify(result))

        expect(firstScreenMs).toBeLessThan(10_000)
        expect(scrollP95Ms).toBeLessThan(scrollP95BudgetMs)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
