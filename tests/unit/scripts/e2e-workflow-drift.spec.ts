import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkWorkflowDrift } from '../../../scripts/check-e2e-workflow-drift.mjs'

const scripts = {
    'test:e2e': 'playwright test --config playwright.e2e.config.ts',
    'test:e2e:smoke': 'playwright test tests/e2e/login.spec.ts --config playwright.e2e.config.ts --project=chromium',
    'test:e2e:sharing': 'pnpm build && playwright test --config playwright.sharing.config.ts',
    'test:visual': 'playwright test tests/visual',
}

const validE2e = `name: E2E
on:
  push:
    branches: [master]
env:
  E2E_PERF_P95_BUDGET_MS: "300"
jobs:
  chromium:
    name: Main e2e
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pnpm exec playwright install --with-deps chromium
      - name: Install CJK fonts
        run: sudo apt-get install -y --no-install-recommends fonts-noto-cjk
      - run: pnpm exec playwright test --config playwright.e2e.config.ts --project=chromium
`

const validSmoke = `name: Test
on:
  push:
jobs:
  e2e-smoke:
    name: E2E smoke
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pnpm exec playwright install --with-deps chromium
      - name: Install CJK fonts
        run: sudo apt-get install -y --no-install-recommends fonts-noto-cjk
      - run: pnpm run test:e2e:smoke
`

let root: string

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'e2e-workflow-drift-'))
    await mkdir(join(root, '.github/workflows'), { recursive: true })
    await writeFile(join(root, 'package.json'), JSON.stringify({ scripts }))
})

afterEach(async () => {
    await rm(root, { recursive: true, force: true })
})

async function writeWorkflow(name: string, content: string): Promise<void> {
    await writeFile(join(root, '.github/workflows', name), content)
}

describe('E2E 工作流漂移机检', () => {
    it('基线工作流通过并统计 Playwright job 数', async () => {
        await writeWorkflow('e2e.yml', validE2e)
        await writeWorkflow('test.yml', validSmoke)
        const { errors, checked } = checkWorkflowDrift({ root })
        expect(errors).toEqual([])
        expect(checked).toBe(2)
    })

    it('缺少 CJK 字体、项目过滤、预算或浏览器安装时返回具体漂移项', async () => {
        await writeWorkflow('e2e.yml', validE2e
            .replace(/ {6}- name: Install CJK fonts\n {8}run: sudo apt-get install -y --no-install-recommends fonts-noto-cjk\n/, '')
            .replace(' --project=chromium', '')
            .replace('  E2E_PERF_P95_BUDGET_MS: "300"\n', '')
            .replace('pnpm exec playwright install --with-deps chromium', 'echo skip install'))
        await writeWorkflow('test.yml', validSmoke
            .replace(/ {6}- name: Install CJK fonts\n {8}run: sudo apt-get install -y --no-install-recommends fonts-noto-cjk\n/, ''))
        const { errors } = checkWorkflowDrift({ root })
        expect(errors.some((error) => error.includes('fonts-noto-cjk'))).toBe(true)
        expect(errors.some((error) => error.includes('缺少 --project='))).toBe(true)
        expect(errors.some((error) => error.includes('E2E_PERF_P95_BUDGET_MS'))).toBe(true)
        expect(errors.some((error) => error.includes('playwright install chromium'))).toBe(true)
    })

    it('pnpm run 后追加 --、npx 直接调用与预算不一致均被拦截', async () => {
        await writeWorkflow('e2e.yml', validE2e.replace(
            'pnpm exec playwright test --config playwright.e2e.config.ts --project=chromium',
            'pnpm run test:e2e -- --project=chromium',
        ))
        await writeWorkflow('weekly.yml', `name: Weekly
on:
  schedule:
    - cron: '0 12 * * 5'
env:
  E2E_PERF_P95_BUDGET_MS: "500"
jobs:
  full:
    runs-on: ubuntu-latest
    steps:
      - run: npx playwright install --with-deps chromium
      - run: sudo apt-get install -y --no-install-recommends fonts-noto-cjk
      - run: npx playwright test --config playwright.e2e.config.ts --project=chromium
`)
        const { errors } = checkWorkflowDrift({ root })
        expect(errors.some((error) => error.includes('禁止 pnpm run'))).toBe(true)
        expect(errors.some((error) => error.includes('pnpm exec playwright test'))).toBe(true)
        expect(errors.some((error) => error.includes('预算不一致'))).toBe(true)
    })

    it('仓库实际工作流无漂移', () => {
        const { errors, checked } = checkWorkflowDrift({ root: process.cwd() })
        expect(errors).toEqual([])
        expect(checked).toBeGreaterThan(0)
    })
})
