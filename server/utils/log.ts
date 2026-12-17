/**
 * 轻量结构化日志：按 LOG_LEVEL 过滤，单行 JSON 输出，字段调用方保证脱敏。
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogFields {
    [key: string]: string | number | boolean | null | undefined
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
}

function currentLevel(): LogLevel {
    const value = process.env.LOG_LEVEL
    if (value === 'debug' || value === 'info' || value === 'warn' || value === 'error') {
        return value
    }
    return 'info'
}

export function logEvent(level: LogLevel, scope: string, message: string, fields: LogFields = {}): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[currentLevel()]) {
        return
    }
    const line = JSON.stringify({
        time: new Date().toISOString(),
        level,
        scope,
        message,
        ...fields,
    })
    if (level === 'error') {
        console.error(line)
        return
    }
    if (level === 'warn') {
        console.warn(line)
        return
    }
    console.info(line)
}
