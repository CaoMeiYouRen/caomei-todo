import { describe, expect, it } from 'vitest'
import {
    calculateCost,
    DEFAULT_PRICING_TABLE,
    loadPricingTable,
    UnknownModelError,
} from '../../../shared/ai/pricing'

describe('模型单价与成本', () => {
    it('按 tokens 计算 USD 成本并保持稳定', () => {
        const first = calculateCost('gpt-5', 1_000_000, 1_000_000, DEFAULT_PRICING_TABLE)
        const second = calculateCost('gpt-5', 1_000_000, 1_000_000, DEFAULT_PRICING_TABLE)
        expect(first).toBe(11.25)
        expect(second).toBe(first)

        const partial = calculateCost('gpt-5', 1000, 500, DEFAULT_PRICING_TABLE)
        expect(partial).toBe(0.00625)
    })

    it('未知模型明确报错而不是按 0 计费', () => {
        expect(() => calculateCost('unknown-model', 100, 100, DEFAULT_PRICING_TABLE)).toThrow(UnknownModelError)
    })

    it('支持带日期后缀的模型名', () => {
        expect(calculateCost('gpt-5-2026-01-01', 1_000_000, 0, DEFAULT_PRICING_TABLE)).toBe(1.25)
    })

    it('AI_PRICING_JSON 覆盖同名模型并保留其他模型', () => {
        const table = loadPricingTable(JSON.stringify({
            version: 'custom',
            models: {
                'gpt-5': { inputPerMillion: 1, outputPerMillion: 2 },
                'my-model': { inputPerMillion: 0.5, outputPerMillion: 1.5 },
            },
        }))
        expect(table.version).toBe('custom')
        expect(calculateCost('gpt-5', 1_000_000, 1_000_000, table)).toBe(3)
        expect(calculateCost('my-model', 1_000_000, 0, table)).toBe(0.5)
        expect(calculateCost('deepseek-chat', 0, 0, table)).toBe(0)
        expect(table.models['deepseek-chat']).toEqual(DEFAULT_PRICING_TABLE.models['deepseek-chat'])
    })

    it('拒绝非法覆盖 JSON 与负数 tokens', () => {
        expect(() => loadPricingTable('{not-json')).toThrow('AI_PRICING_JSON 不是合法 JSON')
        expect(() => loadPricingTable(JSON.stringify({ models: { bad: { inputPerMillion: -1 } } })))
            .toThrow('单价无效')
        expect(() => calculateCost('gpt-5', -1, 0, DEFAULT_PRICING_TABLE)).toThrow('tokens 必须为非负数')
    })
})
