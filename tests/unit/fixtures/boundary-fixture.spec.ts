import { existsSync, readFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { generateBoundaryFixture } from '../../../shared/fixtures/boundary-fixture'
import { createDataSource } from '../../../server/database'
import { importJsonPackage } from '../../../server/services/export/json'
import { exportPackageSchema } from '../../../shared/validation/export'
import { runGenerateBoundaryCli } from '../../../scripts/generate-boundary-fixture'

let tempRoot = ''

afterEach(async () => {
    if (tempRoot) {
        await rm(tempRoot, { recursive: true, force: true })
        tempRoot = ''
    }
})

function captureIo() {
    const logs: string[] = []
    const errors: string[] = []
    return {
        io: {
            log: (message: string) => logs.push(message),
            error: (message: string) => errors.push(message),
        },
        logs,
        errors,
    }
}

describe('B44 随机边界测试数据生成器', () => {
    it('固定 seed 可复现，不同 seed 输出不同', () => {
        const first = generateBoundaryFixture({ seed: 'demo-seed' })
        const second = generateBoundaryFixture({ seed: 'demo-seed' })
        const other = generateBoundaryFixture({ seed: 'other-seed' })
        expect(first).toEqual(second)
        expect(first.package).not.toEqual(other.package)
        expect(first.scenarios.counts.lists).toBeGreaterThanOrEqual(20)
        expect(first.package.lists).toHaveLength(24)
    })

    it('覆盖多级计数 / 长中英文名 / 分组空态 / 共享 / 已完成 / 多标签与步骤边界', () => {
        const { package: pkg, scenarios } = generateBoundaryFixture({ seed: 'coverage' })
        expect(exportPackageSchema.safeParse(pkg).success).toBe(true)
        expect(scenarios.emptyListIds.length).toBeGreaterThanOrEqual(1)
        expect(scenarios.singleTaskListIds.length).toBeGreaterThanOrEqual(1)
        expect(scenarios.twoDigitListIds.length).toBeGreaterThanOrEqual(1)
        expect(scenarios.threeDigitListIds.length).toBeGreaterThanOrEqual(1)
        expect(scenarios.groupedListIds.length).toBeGreaterThan(0)
        expect(scenarios.ungroupedListIds.length).toBeGreaterThan(0)
        expect(scenarios.emptyGroupIds).toHaveLength(1)
        expect(scenarios.sharedListIds).toHaveLength(3)
        expect(scenarios.completedOnlyListIds).toHaveLength(1)
        expect(scenarios.longNameListIds).toHaveLength(2)
        expect(scenarios.multiTagTaskIds.length).toBeGreaterThan(0)
        expect(scenarios.noTagTaskIds.length).toBeGreaterThan(0)
        expect(scenarios.manyStepTaskIds.length).toBeGreaterThan(0)

        const countsByList = new Map<string, number>()
        for (const task of pkg.tasks) {
            expect(pkg.lists.some((list) => list.id === task.listId)).toBe(true)
            countsByList.set(task.listId, (countsByList.get(task.listId) ?? 0) + 1)
        }
        for (const id of scenarios.emptyListIds) {
            expect(countsByList.get(id) ?? 0).toBe(0)
        }
        for (const id of scenarios.singleTaskListIds) {
            expect(countsByList.get(id)).toBe(1)
        }
        for (const id of scenarios.twoDigitListIds) {
            const count = countsByList.get(id) ?? 0
            expect(count).toBeGreaterThanOrEqual(10)
            expect(count).toBeLessThan(100)
        }
        for (const id of scenarios.threeDigitListIds) {
            expect(countsByList.get(id) ?? 0).toBeGreaterThanOrEqual(100)
        }

        const stepIds = pkg.tasks.flatMap((task) => task.steps.map((step) => step.id))
        expect(new Set(pkg.lists.map((list) => list.id)).size).toBe(pkg.lists.length)
        expect(new Set(pkg.tasks.map((task) => task.id)).size).toBe(pkg.tasks.length)
        expect(new Set(stepIds).size).toBe(stepIds.length)
        expect(new Set(pkg.tags.map((tag) => tag.id)).size).toBe(pkg.tags.length)
        expect(new Set(pkg.groups.map((group) => group.id)).size).toBe(pkg.groups.length)
        const allIds = [
            ...pkg.lists.map((list) => list.id),
            ...pkg.tasks.map((task) => task.id),
            ...stepIds,
            ...pkg.tags.map((tag) => tag.id),
            ...pkg.groups.map((group) => group.id),
        ]
        expect(new Set(allIds).size).toBe(allIds.length)
        for (const scenarioIds of [
            scenarios.emptyListIds, scenarios.singleTaskListIds, scenarios.twoDigitListIds, scenarios.threeDigitListIds,
            scenarios.groupedListIds, scenarios.ungroupedListIds, scenarios.sharedListIds, scenarios.longNameListIds,
        ]) {
            expect(scenarioIds.every((id) => pkg.lists.some((list) => list.id === id))).toBe(true)
        }
        for (const scenarioIds of [
            scenarios.longTitleTaskIds, scenarios.multiTagTaskIds, scenarios.noTagTaskIds, scenarios.manyStepTaskIds,
        ]) {
            expect(scenarioIds.every((id) => pkg.tasks.some((task) => task.id === id))).toBe(true)
        }

        const names = pkg.lists.map((list) => list.name)
        expect(names.some((name) => /[\u4E00-\u9FFF]{40,}/.test(name))).toBe(true)
        expect(names.some((name) => name.length >= 100 && /[A-Za-z ]{40,}/.test(name))).toBe(true)
        expect(pkg.groups.some((group) => group.id === scenarios.emptyGroupIds[0])).toBe(true)
        expect(pkg.lists.some((list) => list.groupId === scenarios.emptyGroupIds[0])).toBe(false)

        const completedOnly = new Set(scenarios.completedOnlyListIds)
        const completedOnlyTasks = pkg.tasks.filter((task) => completedOnly.has(task.listId))
        expect(completedOnlyTasks.length).toBeGreaterThan(0)
        expect(completedOnlyTasks.every((task) => task.status === 'done' && task.completedAt)).toBe(true)

        const multiTag = pkg.tasks.find((task) => task.id === scenarios.multiTagTaskIds[0])!
        expect(multiTag.tags.length).toBeGreaterThanOrEqual(3)
        expect(pkg.tasks.filter((task) => task.tags.length === 0).length).toBeGreaterThan(0)
        const manyStep = pkg.tasks.find((task) => task.id === scenarios.manyStepTaskIds[0])!
        expect(manyStep.steps.length).toBeGreaterThanOrEqual(12)
        expect(pkg.tags.every((tag) => tag.name.length <= 40)).toBe(true)
        expect(pkg.tasks.every((task) => task.title.length <= 500)).toBe(true)
        expect(pkg.lists.every((list) => list.name.length <= 120)).toBe(true)

        const serialized = JSON.stringify(pkg)
        expect(serialized).not.toContain('MSTODO_ACCESS_TOKEN')
        expect(serialized).not.toContain('migration/mstodo')
    })

    it('生成的 fixture 可被现有 JSON 导入服务完整导入（主键 / 引用一致）', async () => {
        const { package: pkg } = generateBoundaryFixture({ seed: 'importable' })
        const dataSource = createDataSource('sqlite://:memory:')
        await dataSource.initialize()
        try {
            await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL, "email" text)')
            await dataSource.runMigrations()
            await dataSource.query('INSERT INTO "user" ("id", "email") VALUES (?, ?)', ['fixture-owner', 'fixture@example.com'])
            const result = await importJsonPackage(dataSource, 'fixture-owner', pkg)
            expect(result.lists).toBe(pkg.lists.length)
            expect(result.tasks).toBe(pkg.tasks.length)
            expect(result.tags).toBe(pkg.tags.length)
            const taskCounts = await dataSource.query(
                'SELECT (SELECT COUNT(*) FROM task_steps) AS steps, (SELECT COUNT(*) FROM task_tags) AS taskTags, (SELECT COUNT(*) FROM list_groups) AS groups',
            ) as Array<{ steps: number, taskTags: number, groups: number }>
            expect(Number(taskCounts[0]?.steps ?? 0)).toBe(pkg.tasks.reduce((sum, task) => sum + task.steps.length, 0))
            expect(Number(taskCounts[0]?.taskTags ?? 0)).toBe(pkg.tasks.reduce((sum, task) => sum + task.tags.length, 0))
            expect(Number(taskCounts[0]?.groups ?? 0)).toBe(pkg.groups.length)
        } finally {
            await dataSource.destroy()
        }
    })

    it('CLI 写出 schema fixture 与场景元信息，固定 seed 字节可复现', async () => {
        tempRoot = await mkdtemp(join(tmpdir(), 'caomei-boundary-'))
        const firstPath = join(tempRoot, 'first.export.json')
        const secondPath = join(tempRoot, 'second.export.json')
        for (const path of [firstPath, secondPath]) {
            const capture = captureIo()
            expect(runGenerateBoundaryCli(['--seed', 'cli-seed', '--out', path], capture.io)).toBe(0)
            expect(capture.errors).toEqual([])
            expect(capture.logs.join('\n')).toContain('seed=cli-seed')
        }
        const firstText = await readFile(firstPath, 'utf8')
        const secondText = await readFile(secondPath, 'utf8')
        expect(firstText).toBe(secondText)
        expect(exportPackageSchema.safeParse(JSON.parse(firstText)).success).toBe(true)
        const meta = JSON.parse(readFileSync(`${firstPath}.scenarios.json`, 'utf8'))
        expect(meta.seed).toBe('cli-seed')
        expect(meta.scenarios.sharedListIds).toHaveLength(3)

        const duplicate = captureIo()
        expect(runGenerateBoundaryCli(['--seed', 'cli-seed', '--out', firstPath], duplicate.io)).toBe(1)
        expect(duplicate.errors.join('\n')).toContain('已存在')

        const exportOnlyPath = join(tempRoot, 'export-only.export.json')
        const firstExportOnly = captureIo()
        expect(runGenerateBoundaryCli(['--seed', 'export-only', '--out', exportOnlyPath], firstExportOnly.io)).toBe(0)
        await rm(`${exportOnlyPath}.scenarios.json`)
        const overwrite = captureIo()
        expect(runGenerateBoundaryCli(['--seed', 'export-only', '--out', exportOnlyPath], overwrite.io)).toBe(1)
        expect(overwrite.errors.join('\n')).toContain('已存在')

        const small = captureIo()
        expect(runGenerateBoundaryCli(['--seed', 'x', '--list-count', '19'], small.io)).toBe(1)
        expect(small.errors.join('\n')).toContain('不少于 20')

        const dryRunPath = join(tempRoot, 'dry.export.json')
        const dry = captureIo()
        expect(runGenerateBoundaryCli(['--seed', 'dry', '--out', dryRunPath, '--dry-run'], dry.io)).toBe(0)
        expect(existsSync(dryRunPath)).toBe(false)

        const forbidden = captureIo()
        const migrationOut = join(process.cwd(), 'migration', 'fixtures', 'boundary.json')
        expect(runGenerateBoundaryCli(['--seed', 'forbidden', '--out', migrationOut], forbidden.io)).toBe(1)
        expect(forbidden.errors.join('\n')).toContain('migration/')
        expect(existsSync(migrationOut)).toBe(false)
        const upper = captureIo()
        const upperOut = join(process.cwd(), 'MIGRATION', 'fixtures', 'boundary.json')
        expect(runGenerateBoundaryCli(['--seed', 'forbidden', '--out', upperOut], upper.io)).toBe(1)
        expect(upper.errors.join('\n')).toContain('migration/')
    })
})
