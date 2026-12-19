import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkPlanProgress, parseProgressRows } from '../../../scripts/check-plan-progress.mjs'

const planDir = resolve(process.cwd(), 'docs/plan')

interface FixtureOptions {
    done?: number
    total?: number
    rows?: string[]
    gate?: string
    atomic?: number
    extra?: string
}

function fixture({ done = 4, total = 16, rows, gate = '16 条、32–36 人日', atomic = 16, extra = '' }: FixtureOptions = {}) {
    const table = rows ?? [
        '| M7.1 发布 | 4 / 6 | 进行中 | M7.1.1 / M7.1.2 | Review Gate Pass | 计划 14 → 4 |',
        '| M7.2 审计 | 0 / 5 | 未开始 | — | — | 计划 10 → 0 |',
        '| M7.3 复评 | 0 / 1 | 未开始 | — | — | 计划 3 → 0 |',
        '| M7.4 预研 | 0 / 2 | 未开始 | — | — | 计划 5 → 0 |',
        '| M7.5 验收 | 0 / 2 | 未开始 | — | — | 计划 3 → 0 |',
    ]
    const headings = Array.from({ length: atomic }, (_, index) => `#### M7.1.${index + 1} 条目`).join('\n')
    return `# 当前阶段待办

**M7 质量：进行中（${done} / ${total}）。**

## 2. 启动门槛

| 编号 | 门槛 | 状态 | 约束 |
| --- | --- | --- | --- |
| G-M7-6 | 容量 | 已确认 | ${gate}；单条目 ≤10 代码文件 |

## 3. 进度表

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
${table.join('\n')}

## 4. 主线与原子条目

${headings}

${extra}
`
}

const roadmap = `# 阶段

| 阶段 | 状态 | 主题 | 详情 |
| --- | --- | --- | --- |
| M6 | 已闭环（12 / 12） | 收口 | [归档](./archive/todo-archive-phases-m6.md) |
`

describe('规划进度门禁', () => {
    it('当前仓库的 todo / roadmap 自洽', () => {
        const result = checkPlanProgress({
            todo: readFileSync(resolve(planDir, 'todo.md'), 'utf8'),
            roadmap: readFileSync(resolve(planDir, 'roadmap.md'), 'utf8'),
            planDir,
        })
        expect(result.errors).toEqual([])
        expect(result.ok).toBe(true)
    })

    it('当前无进行中阶段时通过且不要求进度表', () => {
        const todo = '# 当前阶段待办\n\n**当前无进行中阶段。**\n\n- 下一阶段待用户授权。\n'
        const result = checkPlanProgress({ todo, roadmap, planDir })
        expect(result.errors).toEqual([])
        expect(result.ok).toBe(true)
    })

    it('同时包含无进行中阶段与进行中阶段时仍按阶段校验', () => {
        const todo = `${fixture({ done: 5 })} 当前无进行中阶段\n`
        const result = checkPlanProgress({ todo, roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('phase-done')
    })

    it('阶段说明中出现「进度表」字样时仍解析真正的进度表章节', () => {
        const todo = fixture().replace('## 2. 启动门槛', '说明：本轮不写入进度表。\n\n## 2. 启动门槛')
        const rows = parseProgressRows(todo)
        expect(rows).toHaveLength(5)
        expect(rows[0]).toMatchObject({ done: 4, total: 6 })
    })

    it('说明性小节不计入原子条目数', () => {
        const todo = fixture({ atomic: 16, extra: '#### 阻塞说明：M7.1.4（2026-12-10）\n\n说明文字\n' })
        const result = checkPlanProgress({ todo, roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).not.toContain('phase-total')
    })

    it('解析进度表的分子分母与容量', () => {
        const rows = parseProgressRows(fixture())
        expect(rows).toHaveLength(5)
        expect(rows[0]).toMatchObject({ done: 4, total: 6, planned: 14, actual: 4 })
    })

    it('段首总数与进度表分母不一致时失败', () => {
        const result = checkPlanProgress({ todo: fixture({ total: 15 }), roadmap, planDir })
        expect(result.ok).toBe(false)
        expect(result.errors.map((error) => error.rule)).toContain('phase-total')
    })

    it('段首完成数与分子之和不一致时失败', () => {
        const result = checkPlanProgress({ todo: fixture({ done: 5 }), roadmap, planDir })
        expect(result.ok).toBe(false)
        expect(result.errors.map((error) => error.rule)).toContain('phase-done')
    })

    it('有完成条目但审计列不是 Review Gate Pass 时失败', () => {
        const rows = ['| M7.1 发布 | 1 / 6 | 进行中 | M7.1.1 | 复审中 | 计划 14 → 1 |']
        const result = checkPlanProgress({ todo: fixture({ done: 1, rows }), roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('row-audit')
    })

    it('有完成条目但提交列为空时失败', () => {
        const rows = ['| M7.1 发布 | 1 / 6 | 进行中 | — | Review Gate Pass | 计划 14 → 1 |']
        const result = checkPlanProgress({ todo: fixture({ done: 1, rows }), roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('row-commit')
    })

    it('小条目满额但状态未完成时失败', () => {
        const rows = ['| M7.1 发布 | 6 / 6 | 进行中 | M7.1.1 | Review Gate Pass | 计划 14 → 6 |']
        const result = checkPlanProgress({ todo: fixture({ done: 6, total: 6, rows, atomic: 6 }), roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('row-status')
    })

    it('零完成条目允许标记为已阻塞', () => {
        const rows = ['| M7.3 复评 | 0 / 1 | 已阻塞 | — | — | 计划 3 → 0 |']
        const result = checkPlanProgress({ todo: fixture({ done: 0, total: 1, rows, atomic: 1 }), roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).not.toContain('row-status')
    })

    it('零完成条目不能标记为已完成', () => {
        const rows = ['| M7.3 复评 | 0 / 1 | 已完成 | — | — | 计划 3 → 0 |']
        const result = checkPlanProgress({ todo: fixture({ done: 0, total: 1, rows, atomic: 1 }), roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('row-status')
    })

    it('实际 commits 超过计划人日时失败', () => {
        const rows = ['| M7.1 发布 | 1 / 6 | 进行中 | M7.1.1 | Review Gate Pass | 计划 2 → 3 |']
        const result = checkPlanProgress({ todo: fixture({ done: 1, rows }), roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('capacity')
    })

    it('计划人日合计超出门槛区间时失败', () => {
        const rows = [
            '| M7.1 发布 | 0 / 1 | 未开始 | — | — | 计划 60 → 0 |',
        ]
        const result = checkPlanProgress({ todo: fixture({ done: 0, total: 1, rows, atomic: 1 }), roadmap, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('capacity')
    })

    it('已归档阶段缺少归档链接时失败', () => {
        const broken = '| 阶段 | 状态 | 主题 | 详情 |\n| --- | --- | --- | --- |\n| M6 | 已闭环（12 / 12） | 收口 | 无 |\n'
        const result = checkPlanProgress({ todo: fixture(), roadmap: broken, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('archive-link')
    })

    it('归档链接指向不存在的文件时失败', () => {
        const broken = '| 阶段 | 状态 | 主题 | 详情 |\n| --- | --- | --- | --- |\n| M6 | 已归档 | 收口 | [归档](./archive/不存在.md) |\n'
        const result = checkPlanProgress({ todo: fixture(), roadmap: broken, planDir })
        expect(result.errors.map((error) => error.rule)).toContain('archive-link')
    })

    it('显式例外可跳过规则并留痕', () => {
        const todo = fixture({ done: 5, extra: '<!-- plan-progress: allow phase-done 文档合并期临时偏差 -->' })
        const result = checkPlanProgress({ todo, roadmap, planDir })
        expect(result.ok).toBe(true)
        expect(result.warnings.map((warning) => warning.rule)).toContain('phase-done')
        expect(result.exceptions[0]).toMatchObject({ rule: 'phase-done' })
    })
})
