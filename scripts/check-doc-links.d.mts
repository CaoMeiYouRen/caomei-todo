export function stripCode(markdown: string): string
export function extractLinks(markdown: string): string[]
export function isExternalTarget(target: string): boolean
export function findMissingLinks(filePath: string, markdown: string, exists?: (path: string) => boolean): string[]
