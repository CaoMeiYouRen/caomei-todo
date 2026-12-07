import { getEnv } from '../validation/env'

export interface ModelPricing {
    inputPerMillion: number
    outputPerMillion: number
}

export interface PricingTable {
    version: string
    effectiveFrom: string
    models: Record<string, ModelPricing>
}

/**
 * 参考单价（USD / 1M tokens），价格变化快，生产用 AI_PRICING_JSON 覆盖。
 * 未知模型明确报错，不按 0 计费。
 */
export const DEFAULT_PRICING_TABLE: PricingTable = {
    version: '2026-12-07',
    effectiveFrom: '2026-12-01',
    models: {
        'claude-sonnet-4-5': { inputPerMillion: 3, outputPerMillion: 15 },
        'claude-opus-4-1': { inputPerMillion: 15, outputPerMillion: 75 },
        'claude-haiku-4-5': { inputPerMillion: 1, outputPerMillion: 5 },
        'gpt-5': { inputPerMillion: 1.25, outputPerMillion: 10 },
        'gpt-5-mini': { inputPerMillion: 0.25, outputPerMillion: 2 },
        'deepseek-chat': { inputPerMillion: 0.27, outputPerMillion: 1.1 },
        'deepseek-reasoner': { inputPerMillion: 0.55, outputPerMillion: 2.19 },
        'gemini-2.5-pro': { inputPerMillion: 1.25, outputPerMillion: 10 },
        'gemini-2.5-flash': { inputPerMillion: 0.3, outputPerMillion: 2.5 },
    },
}

export class UnknownModelError extends Error {
    constructor(readonly model: string) {
        super(`未知模型单价：${model}`)
        this.name = 'UnknownModelError'
    }
}

interface PricingOverride {
    version?: string
    effectiveFrom?: string
    models?: Record<string, ModelPricing>
}

function isModelPricing(value: unknown): value is ModelPricing {
    if (!value || typeof value !== 'object') {
        return false
    }
    const pricing = value as Record<string, unknown>
    return typeof pricing.inputPerMillion === 'number'
        && pricing.inputPerMillion >= 0
        && typeof pricing.outputPerMillion === 'number'
        && pricing.outputPerMillion >= 0
}

function parseOverride(raw: string): PricingOverride {
    let parsed: unknown
    try {
        parsed = JSON.parse(raw)
    } catch {
        throw new Error('AI_PRICING_JSON 不是合法 JSON')
    }
    if (!parsed || typeof parsed !== 'object') {
        throw new Error('AI_PRICING_JSON 需为对象')
    }
    const override = parsed as PricingOverride
    if (override.models !== undefined) {
        if (!override.models || typeof override.models !== 'object') {
            throw new Error('AI_PRICING_JSON 的 models 需为对象')
        }
        for (const [model, pricing] of Object.entries(override.models)) {
            if (!isModelPricing(pricing)) {
                throw new Error(`AI_PRICING_JSON 中 ${model} 的单价无效`)
            }
        }
    }
    return override
}

/**
 * 合并内置表与环境变量覆盖；覆盖只替换同名模型。
 */
export function loadPricingTable(overrideJson?: string): PricingTable {
    if (!overrideJson?.trim()) {
        return DEFAULT_PRICING_TABLE
    }
    const override = parseOverride(overrideJson)
    return {
        version: override.version ?? DEFAULT_PRICING_TABLE.version,
        effectiveFrom: override.effectiveFrom ?? DEFAULT_PRICING_TABLE.effectiveFrom,
        models: {
            ...DEFAULT_PRICING_TABLE.models,
            ...(override.models ?? {}),
        },
    }
}

let cachedTable: PricingTable | null = null

export function getPricingTable(): PricingTable {
    cachedTable ??= loadPricingTable(getEnv().AI_PRICING_JSON)
    return cachedTable
}

/**
 * 仅用于测试：清除单价表缓存。
 */
export function resetPricingCache(): void {
    cachedTable = null
}

function resolveModel(table: PricingTable, model: string): ModelPricing {
    const normalized = model.trim().toLowerCase()
    const exact = table.models[normalized]
    if (exact) {
        return exact
    }
    // 支持 gpt-5-2026-01 这类带日期后缀的模型名，选最长前缀
    const candidates = Object.keys(table.models)
        .filter((key) => normalized.startsWith(`${key}-`))
        .sort((left, right) => right.length - left.length)
    const matched = candidates[0]
    if (matched) {
        return table.models[matched]!
    }
    throw new UnknownModelError(model)
}

/**
 * 按 tokens 计算 USD 成本；保留 6 位小数，避免浮点噪声。
 */
export function calculateCost(
    model: string,
    tokensIn: number,
    tokensOut: number,
    table: PricingTable = getPricingTable(),
): number {
    if (!Number.isFinite(tokensIn) || tokensIn < 0 || !Number.isFinite(tokensOut) || tokensOut < 0) {
        throw new Error('tokens 必须为非负数')
    }
    const pricing = resolveModel(table, model)
    const cost = (tokensIn / 1_000_000) * pricing.inputPerMillion
        + (tokensOut / 1_000_000) * pricing.outputPerMillion
    return Math.round(cost * 1_000_000) / 1_000_000
}
