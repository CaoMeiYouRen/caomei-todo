import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { waitForHydration } from './hydration'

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

        const viewportResults: Array<Record<string, unknown>> = []
        for (const viewport of [
            { name: 'desktop', width: 1440, height: 900 },
            { name: 'mobile', width: 390, height: 844 },
        ]) {
            const startedAt = Date.now()
            await page.setViewportSize({ width: viewport.width, height: viewport.height })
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
                viewport: viewport.name,
                width: viewport.width,
                rows: 1000,
                firstScreenMs,
                scrollAvgMs: Number((scrollFrames.reduce((sum, value) => sum + value, 0) / scrollFrames.length).toFixed(1)),
                scrollP95Ms: Number(scrollP95Ms.toFixed(1)),
                heapUsedMb: Number(heapUsedMb.toFixed(1)),
                generatedAt: new Date().toISOString(),
            }
            viewportResults.push(result)
            const directory = resolve(process.cwd(), 'artifacts/benchmarks')
            mkdirSync(directory, { recursive: true })
            writeFileSync(resolve(directory, `tasks-1000-${viewport.name}.json`), JSON.stringify(result, null, 2))
            if (viewport.name === 'desktop') {
                writeFileSync(resolve(directory, 'tasks-1000-client.json'), JSON.stringify(result, null, 2))
            }
            console.info('BENCHMARK', JSON.stringify(result))
            expect(firstScreenMs).toBeLessThan(10_000)
            expect(scrollP95Ms).toBeLessThan(scrollP95BudgetMs)
        }
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})


test('常规操作（完成任务）p95 <300ms', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '性能基准只在 Chromium 运行')
    test.setTimeout(90_000)
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        await page.request.put('/api/settings/preferences', { data: { addToTop: false } })
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 常规性能 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        for (let index = 0; index < 15; index += 1) {
            await page.request.post(`/api/lists/${listId}/tasks`, { data: { title: `常规操作 ${suffix}-${index}` } })
        }
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(`/lists/${listId}`)
        await expect(page.locator('.task-item')).toHaveCount(15)
        await waitForHydration(page)
        const durations = await page.evaluate(async () => {
            const times: number[] = []
            const waitForCount = (target: number): Promise<void> => new Promise<void>((done, fail) => {
                const deadline = performance.now() + 2000
                const tick = (): void => {
                    if (document.querySelectorAll('.task-item').length === target) {
                        done()
                        return
                    }
                    if (performance.now() > deadline) {
                        fail(new Error('完成任务等待超时'))
                        return
                    }
                    requestAnimationFrame(tick)
                }
                tick()
            })
            let remaining = document.querySelectorAll('.task-item').length
            for (let index = 0; index < 12; index += 1) {
                const check = document.querySelector<HTMLElement>('.task-item .task-item__check')
                if (!check) {
                    throw new Error('找不到任务完成按钮')
                }
                const started = performance.now()
                check.click()
                await waitForCount(remaining - 1)
                times.push(performance.now() - started)
                remaining -= 1
            }
            return times
        })
        const sorted = [...durations].sort((left, right) => left - right)
        const p95Ms = sorted[Math.floor(sorted.length * 0.95)] ?? 0
        const result = {
            samples: durations.length,
            p50Ms: Number((sorted[Math.floor(sorted.length * 0.5)] ?? 0).toFixed(1)),
            p95Ms: Number(p95Ms.toFixed(1)),
            maxMs: Number((sorted.at(-1) ?? 0).toFixed(1)),
            generatedAt: new Date().toISOString(),
        }
        const directory = resolve(process.cwd(), 'artifacts/benchmarks')
        mkdirSync(directory, { recursive: true })
        writeFileSync(resolve(directory, 'task-operations-p95.json'), JSON.stringify(result, null, 2))
        console.info('OPERATION_BENCHMARK', JSON.stringify(result))
        expect(p95Ms).toBeLessThan(300)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
