import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { generateBoundaryFixture } from '../shared/fixtures/boundary-fixture'

export interface BoundaryCliIo {
    log(message: string): void
    error(message: string): void
}

const USAGE = `边界测试数据生成器（B44）

用法：
  pnpm fixtures:boundary --seed <seed> [--out <export.json>] [--list-count <n>] [--dry-run]

选项：
  --seed <seed>        随机种子（必填；相同 seed 输出完全一致）
  --out <path>         输出符合 ExportPackage schema 的 JSON；默认 artifacts/fixtures/boundary-<seed>.export.json
  --list-count <n>     列表数量，最少 20；默认 24
  --dry-run            只输出摘要，不写文件
  -h, --help           显示帮助

说明：
  - 只生成合成边界数据，不读取 migration/ 真实 To Do 导出、token 或生产数据库；不访问网络。
  - 输出目录默认在 gitignored 的 artifacts/fixtures/；禁止写入 migration/。
  - 共享场景列表 ID 等元信息写入同目录的 .scenarios.json，供测试 API 创建分享。`

function safeSeedFile(seed: string): string {
    return seed.replace(/[^0-9a-zA-Z._-]+/g, '-').slice(0, 60) || 'seed'
}

function normalizeForCompare(path: string): string {
    return resolve(path).replaceAll('\\', '/').toLowerCase()
}

function isInsideMigration(projectRoot: string, targetPath: string): boolean {
    const migrationRoot = resolve(projectRoot, 'migration')
    const candidates: string[] = [migrationRoot]
    let existingAncestor = dirname(resolve(targetPath))
    const missingSegments: string[] = []
    while (!existsSync(existingAncestor) && dirname(existingAncestor) !== existingAncestor) {
        missingSegments.unshift(basename(existingAncestor))
        existingAncestor = dirname(existingAncestor)
    }
    if (existsSync(existingAncestor)) {
        candidates.push(resolve(realpathSync(existingAncestor), ...missingSegments))
    }
    if (existsSync(migrationRoot)) {
        candidates[0] = realpathSync(migrationRoot)
    }
    const migration = normalizeForCompare(candidates[0]!)
    const normalized = normalizeForCompare(resolve(targetPath))
    if (normalized === migration || normalized.startsWith(`${migration}/`)) {
        return true
    }
    const realTarget = candidates[1] ? normalizeForCompare(candidates[1]) : normalized
    return realTarget === migration || realTarget.startsWith(`${migration}/`)
}

export function runGenerateBoundaryCli(argv: string[], io: BoundaryCliIo = console): number {
    let values: { help?: boolean, seed?: string, out?: string, 'list-count'?: string, 'dry-run'?: boolean }
    try {
        values = parseArgs({
            args: argv,
            options: {
                help: { type: 'boolean', short: 'h' },
                seed: { type: 'string' },
                out: { type: 'string' },
                'list-count': { type: 'string' },
                'dry-run': { type: 'boolean' },
            },
            allowPositionals: false,
        }).values
    } catch (error) {
        io.error(error instanceof Error ? error.message : String(error))
        io.error(USAGE)
        return 1
    }
    if (values.help) {
        io.log(USAGE)
        return 0
    }
    if (!values.seed?.trim()) {
        io.error('生成失败：需要 --seed <seed>')
        return 1
    }
    const listCount = values['list-count'] ? Number(values['list-count']) : undefined
    if (listCount !== undefined && (!Number.isInteger(listCount) || listCount < 20)) {
        io.error('生成失败：--list-count 需要是不少于 20 的整数')
        return 1
    }
    const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
    const outPath = resolve(values.out ?? `artifacts/fixtures/boundary-${safeSeedFile(values.seed)}.export.json`)
    if (isInsideMigration(projectRoot, outPath)) {
        io.error('生成失败：输出不能写入 migration/（真实数据目录）')
        return 1
    }
    const result = generateBoundaryFixture({ seed: values.seed, listCount })
    const summary = result.scenarios.counts
    io.log(`seed=${result.seed} lists=${summary.lists} groups=${summary.groups} tasks=${summary.tasks} steps=${summary.steps} tags=${summary.tags}`)
    io.log(`边界：空清单 ${result.scenarios.emptyListIds.length} / 单任务清单 ${result.scenarios.singleTaskListIds.length} / 两位计数 ${result.scenarios.twoDigitListIds.length} / 三位计数 ${result.scenarios.threeDigitListIds.length} / 已完成任务 ${summary.completedTasks}`)
    if (values['dry-run']) {
        io.log('dry-run：未写文件')
        return 0
    }
    const scenariosPath = `${outPath}.scenarios.json`
    if (existsSync(outPath) || existsSync(scenariosPath)) {
        io.error(`生成失败：输出或元信息文件已存在：${outPath}`)
        return 1
    }
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, `${JSON.stringify(result.package, null, 2)}\n`, 'utf8')
    writeFileSync(scenariosPath, `${JSON.stringify({
        seed: result.seed,
        scenarios: result.scenarios,
        usage: '仅用于测试 / 视觉夹具；共享场景请用 scenarios.sharedListIds 通过测试 API 创建分享。',
    }, null, 2)}\n`, 'utf8')
    io.log(`已写出：${outPath}`)
    io.log(`场景元信息：${scenariosPath}`)
    return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const code = runGenerateBoundaryCli(process.argv.slice(2))
    if (code !== 0) {
        process.exitCode = code
    }
}
