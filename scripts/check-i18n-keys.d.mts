export function validateLocales(input: {
    zh: Map<string, string>
    en: Map<string, string>
    usedKeys: Set<string>
}): { errors: string[], stats: { zh: number, en: number, used: number } }
