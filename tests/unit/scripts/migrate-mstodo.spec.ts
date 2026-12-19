import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
    readRawBundle,
    runMigrationCli,
    writeRawBundle,
} from '../../../scripts/migrate-mstodo'
import type { MicrosoftTodoRawBundle } from '../../../shared/migration/microsoft-todo'
import { exportPackageSchema } from '../../../shared/validation/export'

const roots: string[] = []

async function tempRoot(): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'caomei-mstodo-'))
    roots.push(root)
    return root
}

afterEach(async () => {
    while (roots.length) {
        const root = roots.pop()
        if (root) {
            await rm(root, { recursive: true, force: true })
        }
    }
})

function fixture(): MicrosoftTodoRawBundle {
    return {
        account: 'fixture',
        lists: [
            {
                id: 'list-1',
                displayName: '工作',
                tasks: [
                    {
                        id: 'task-1',
                        title: '任务一',
                        dueDateTime: { dateTime: '2026-12-10T09:00:00.0000000', timeZone: 'China Standard Time' },
                        checklistItems: [{ id: 'step-1', displayName: '步骤一', isChecked: false }],
                    },
                ],
            },
        ],
    }
}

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

describe('migrate:mstodo CLI', () => {
    it('raw 目录读写往返并保持 checklistItems', async () => {
        const root = await tempRoot()
        const rawDir = join(root, 'raw')
        writeRawBundle(rawDir, fixture())
        expect(existsSync(join(rawDir, 'lists.json'))).toBe(true)
        expect(readdirSync(join(rawDir, 'tasks'))).toContain('list-1.json')
        expect(readdirSync(join(rawDir, 'checklists'))).toContain('task-1.json')
        const loaded = readRawBundle(rawDir)
        expect(loaded.lists[0]?.tasks?.[0]?.checklistItems).toEqual([
            { id: 'step-1', displayName: '步骤一', isChecked: false },
        ])
    })

    it('--dry-run 只打印计划且不写文件；正式运行写出导入包、提醒、警告与 import-map', async () => {
        const root = await tempRoot()
        const rawDir = join(root, 'raw')
        const outDir = join(root, 'out')
        writeRawBundle(rawDir, fixture())

        const dry = captureIo()
        const dryCode = await runMigrationCli(
            ['--raw', rawDir, '--out', outDir, '--dry-run'],
            dry.io,
            {},
            { now: new Date('2026-12-20T00:00:00.000Z') },
        )
        expect(dryCode).toBe(0)
        expect(dry.logs.join('\n')).toContain('任务 create 1')
        expect(existsSync(outDir)).toBe(false)

        const run = captureIo()
        const code = await runMigrationCli(
            ['--raw', rawDir, '--out', outDir],
            run.io,
            {},
            { now: new Date('2026-12-20T00:00:00.000Z') },
        )
        expect(code).toBe(0)
        expect(run.errors).toEqual([])
        const packageJson = JSON.parse(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8'))
        expect(exportPackageSchema.safeParse(packageJson).success).toBe(true)
        expect(packageJson.tasks).toHaveLength(1)
        expect(packageJson.tasks[0].dueAt).toBe('2026-12-10T01:00:00.000Z')
        const reminders = JSON.parse(readFileSync(join(outDir, 'normalized', 'reminders.json'), 'utf8'))
        expect(reminders).toEqual([])
        const warnings = JSON.parse(readFileSync(join(outDir, 'warnings.json'), 'utf8')) as Array<{ code: string }>
        expect(warnings.map((item) => item.code)).toContain('limitation_my_day')
        const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'))
        expect(manifest.plan.tasks.create).toBe(1)
        const firstMap = JSON.parse(readFileSync(join(outDir, 'import-map.json'), 'utf8'))
        expect(firstMap.tasks['list-1:task-1']).toBeTruthy()

        const second = captureIo()
        const secondCode = await runMigrationCli(
            ['--raw', rawDir, '--out', outDir],
            second.io,
            {},
            { now: new Date('2026-12-20T00:00:00.000Z') },
        )
        expect(secondCode).toBe(0)
        expect(second.logs.join('\n')).toContain('任务 create 0 / update 0 / unchanged 1')
        const secondMap = JSON.parse(readFileSync(join(outDir, 'import-map.json'), 'utf8'))
        expect(secondMap.tasks['list-1:task-1']).toBe(firstMap.tasks['list-1:task-1'])
        expect(secondMap.fingerprints).toEqual(firstMap.fingerprints)
    })

    it('缺少参数、互斥选项与 help 行为正确', async () => {
        const missing = captureIo()
        expect(await runMigrationCli([], missing.io, {})).toBe(1)
        expect(missing.errors.join('\n')).toContain('需要指定 --raw')

        const conflict = captureIo()
        expect(await runMigrationCli(['--raw', 'x', '--from-graph'], conflict.io, {})).toBe(1)
        expect(conflict.errors.join('\n')).toContain('不能同时使用')

        const help = captureIo()
        expect(await runMigrationCli(['--help'], help.io, {})).toBe(0)
        expect(help.logs.join('\n')).toContain('Microsoft To Do')
    })

    it('支持单个 raw JSON 与 --from-graph 缺 token 时报错，不产生副作用', async () => {
        const root = await tempRoot()
        const rawFile = join(root, 'bundle.json')
        await writeFile(rawFile, JSON.stringify({
            account: 'file-account',
            lists: [{ id: 'l1', displayName: '清单', tasks: [{ id: 't1', title: '任务' }] }],
        }), 'utf8')
        const outDir = join(root, 'out-file')
        const fileRun = captureIo()
        expect(await runMigrationCli(['--raw', rawFile, '--out', outDir], fileRun.io, {})).toBe(0)
        expect(existsSync(join(outDir, 'normalized', 'import.json'))).toBe(true)

        const graphRun = captureIo()
        const graphCode = await runMigrationCli(
            ['--from-graph', '--out', join(root, 'out-graph')],
            graphRun.io,
            {},
        )
        expect(graphCode).toBe(1)
        expect(graphRun.errors.join('\n')).toContain('MSTODO_ACCESS_TOKEN')
        expect(existsSync(join(root, 'out-graph'))).toBe(false)
    })
})
