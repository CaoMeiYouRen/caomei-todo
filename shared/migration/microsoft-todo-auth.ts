export const DEFAULT_MICROSOFT_TODO_SCOPE = 'Tasks.Read'
export const DEFAULT_MICROSOFT_TENANT = 'common'

const DEFAULT_LOGIN_BASE_URL = 'https://login.microsoftonline.com'
const DEVICE_CODE_GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:device_code'
const SAFE_OAUTH_ERROR_CODE = /^[A-Za-z0-9_.-]+$/
const CLIENT_ID_PATTERN = /^[A-Za-z0-9._-]+$/
const TENANT_PATTERN = /^(?:common|consumers|organizations|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/
const ALLOWED_SCOPES = new Set(['Tasks.Read', 'offline_access'])
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000

export interface MicrosoftDeviceCodePrompt {
    verificationUri: string
    userCode: string
    expiresInSeconds: number
    intervalSeconds: number
}

export interface MicrosoftDeviceCodeGrant {
    deviceCode: string
    prompt: MicrosoftDeviceCodePrompt
}

export interface RequestMicrosoftDeviceCodeOptions {
    clientId: string
    tenant?: string
    scope?: string
    fetchImpl?: typeof fetch
    baseUrl?: string
    requestTimeoutMs?: number
}

export interface PollMicrosoftDeviceCodeTokenOptions {
    clientId: string
    tenant?: string
    deviceCode: string
    intervalSeconds: number
    expiresInSeconds: number
    fetchImpl?: typeof fetch
    baseUrl?: string
    sleep?: (ms: number) => Promise<void>
    now?: () => number
    requestTimeoutMs?: number
}

export interface AcquireMicrosoftTodoAccessTokenOptions extends RequestMicrosoftDeviceCodeOptions {
    sleep?: (ms: number) => Promise<void>
    now?: () => number
    onDeviceCode?: (prompt: MicrosoftDeviceCodePrompt) => void
}

function defaultSleep(ms: number): Promise<void> {
    if (ms <= 0) {
        return Promise.resolve()
    }
    return new Promise((resolve) => setTimeout(resolve, ms))
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readJsonRecord(response: Response): Promise<Record<string, unknown> | null> {
    try {
        const data: unknown = await response.json()
        return isRecord(data) ? data : null
    } catch {
        return null
    }
}

function readNonEmptyString(data: Record<string, unknown> | null, key: string): string | undefined {
    const value = data?.[key]
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function hasControlCharacters(value: string): boolean {
    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index)
        if (code < 0x20 || code === 0x7f) {
            return true
        }
    }
    return false
}

function normalizeTimeoutMs(value?: number): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : DEFAULT_REQUEST_TIMEOUT_MS
}

async function postFormWithTimeout(
    fetchImpl: typeof fetch,
    url: string,
    body: URLSearchParams,
    timeoutMs: number,
): Promise<Response> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
        return await fetchImpl(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                Accept: 'application/json',
            },
            body: body.toString(),
            signal: controller.signal,
        })
    } catch {
        if (controller.signal.aborted) {
            throw new Error('Microsoft 登录服务请求超时，请检查网络后重试')
        }
        throw new Error('无法连接 Microsoft 登录服务，请检查网络后重试')
    } finally {
        clearTimeout(timer)
    }
}

function readPositiveNumber(data: Record<string, unknown> | null, key: string): number | undefined {
    const value = data?.[key]
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

function normalizeClientId(clientId: string): string {
    const value = clientId.trim()
    if (!value) {
        throw new Error('缺少 Microsoft Entra 应用 client_id（请设置 MSTODO_CLIENT_ID 或使用 --client-id）')
    }
    if (!CLIENT_ID_PATTERN.test(value)) {
        throw new Error('MSTODO_CLIENT_ID 格式非法')
    }
    return value
}

export function normalizeMicrosoftTenant(tenant?: string): string {
    const value = (tenant?.trim() || DEFAULT_MICROSOFT_TENANT).toLowerCase()
    if (!TENANT_PATTERN.test(value)) {
        throw new Error('MSTODO_TENANT 仅支持 common、consumers、organizations 或目录 GUID')
    }
    return value
}

function normalizeScope(scope?: string): string {
    const value = scope?.trim() || DEFAULT_MICROSOFT_TODO_SCOPE
    const parts = value.split(/\s+/).filter(Boolean)
    if (!parts.includes('Tasks.Read') || parts.some((part) => !ALLOWED_SCOPES.has(part))) {
        throw new Error('设备码 scope 仅允许 Tasks.Read（可选 offline_access）')
    }
    return [...new Set(parts)].join(' ')
}

function normalizeLoginBaseUrl(baseUrl?: string): string {
    const value = baseUrl?.trim() || DEFAULT_LOGIN_BASE_URL
    let parsed: URL
    try {
        parsed = new URL(value)
    } catch {
        throw new Error('Microsoft 登录服务地址非法')
    }
    if (parsed.protocol !== 'https:') {
        throw new Error('Microsoft 登录服务地址必须使用 HTTPS')
    }
    return parsed.toString().replace(/\/+$/, '')
}

function endpointUrl(baseUrl: string, tenant: string, endpoint: string): string {
    return `${baseUrl}/${encodeURIComponent(tenant)}/oauth2/v2.0/${endpoint}`
}

function oauthErrorCode(data: Record<string, unknown> | null): string | undefined {
    const value = data?.error
    return typeof value === 'string' && SAFE_OAUTH_ERROR_CODE.test(value) ? value : undefined
}

function oauthErrorResponseMessage(status: number, code?: string): string {
    return `Microsoft 登录服务返回错误：HTTP ${status}${code ? `（${code}）` : ''}`
}

/**
 * 申请设备码（只读 Tasks.Read）。device_code 仅返回给调用方用于轮询，不进入日志。
 */
export async function requestMicrosoftDeviceCode(options: RequestMicrosoftDeviceCodeOptions): Promise<MicrosoftDeviceCodeGrant> {
    const clientId = normalizeClientId(options.clientId)
    const tenant = normalizeMicrosoftTenant(options.tenant)
    const scope = normalizeScope(options.scope)
    const baseUrl = normalizeLoginBaseUrl(options.baseUrl)
    const fetchImpl = options.fetchImpl ?? fetch
    const body = new URLSearchParams({
        client_id: clientId,
        scope,
    })
    const response = await postFormWithTimeout(
        fetchImpl,
        endpointUrl(baseUrl, tenant, 'devicecode'),
        body,
        normalizeTimeoutMs(options.requestTimeoutMs),
    )
    const data = await readJsonRecord(response)
    if (!response.ok) {
        throw new Error(oauthErrorResponseMessage(response.status, oauthErrorCode(data)))
    }
    const deviceCode = readNonEmptyString(data, 'device_code')
    const userCode = readNonEmptyString(data, 'user_code')
    const verificationUri = readNonEmptyString(data, 'verification_uri')
    const expiresInSeconds = readPositiveNumber(data, 'expires_in')
    const intervalSeconds = readPositiveNumber(data, 'interval') ?? 5
    if (!deviceCode || !userCode || !verificationUri || !expiresInSeconds) {
        throw new Error('Microsoft 设备码响应缺少必要字段')
    }
    if (hasControlCharacters(userCode) || hasControlCharacters(verificationUri)) {
        throw new Error('Microsoft 设备码响应包含非法控制字符')
    }
    let parsedVerificationUri: URL
    try {
        parsedVerificationUri = new URL(verificationUri)
    } catch {
        throw new Error('Microsoft 设备码响应包含非法验证地址')
    }
    if (parsedVerificationUri.protocol !== 'https:') {
        throw new Error('Microsoft 设备码响应验证地址必须使用 HTTPS')
    }
    return {
        deviceCode,
        prompt: {
            verificationUri,
            userCode,
            expiresInSeconds,
            intervalSeconds,
        },
    }
}

/**
 * 按设备码轮询令牌端点；只返回内存中的 access token，不缓存、不写入任何文件。
 */
export async function pollMicrosoftDeviceCodeToken(options: PollMicrosoftDeviceCodeTokenOptions): Promise<string> {
    const clientId = normalizeClientId(options.clientId)
    const tenant = normalizeMicrosoftTenant(options.tenant)
    const baseUrl = normalizeLoginBaseUrl(options.baseUrl)
    const fetchImpl = options.fetchImpl ?? fetch
    const sleep = options.sleep ?? defaultSleep
    const now = options.now ?? Date.now
    const deviceCode = options.deviceCode.trim()
    if (!deviceCode) {
        throw new Error('缺少设备码，无法完成登录')
    }
    if (!Number.isFinite(options.expiresInSeconds) || options.expiresInSeconds <= 0) {
        throw new Error('设备码有效期非法')
    }
    let intervalMs = Math.max(1, Math.ceil(options.intervalSeconds || 5)) * 1000
    const deadline = now() + options.expiresInSeconds * 1000
    const tokenUrl = endpointUrl(baseUrl, tenant, 'token')
    const timeoutMs = normalizeTimeoutMs(options.requestTimeoutMs)

    for (;;) {
        if (now() >= deadline) {
            throw new Error('设备码已过期，请重新运行命令获取新的代码')
        }
        const waitMs = Math.min(intervalMs, Math.max(0, deadline - now()))
        await sleep(waitMs)
        if (now() >= deadline) {
            throw new Error('设备码已过期，请重新运行命令获取新的代码')
        }
        const response = await postFormWithTimeout(
            fetchImpl,
            tokenUrl,
            new URLSearchParams({
                grant_type: DEVICE_CODE_GRANT_TYPE,
                client_id: clientId,
                device_code: deviceCode,
            }),
            timeoutMs,
        )
        const data = await readJsonRecord(response)
        if (response.ok) {
            const accessToken = readNonEmptyString(data, 'access_token')
            if (!accessToken) {
                throw new Error('Microsoft 令牌响应缺少 access_token')
            }
            return accessToken
        }
        const errorCode = oauthErrorCode(data)
        if (errorCode === 'authorization_pending') {
            continue
        }
        if (errorCode === 'slow_down') {
            intervalMs += 5000
            continue
        }
        if (errorCode === 'expired_token') {
            throw new Error('设备码已过期，请重新运行命令获取新的代码')
        }
        if (errorCode === 'authorization_declined') {
            throw new Error('用户拒绝授权或登录未完成，未获取到 access token')
        }
        if (errorCode === 'bad_verification_code') {
            throw new Error('设备码无效，请重新运行命令获取新的代码')
        }
        throw new Error(oauthErrorResponseMessage(response.status, errorCode))
    }
}

/**
 * 设备码完整流程：申请设备码 → 提示用户在浏览器登录 → 轮询取得内存 access token。
 */
export async function acquireMicrosoftTodoAccessTokenByDeviceCode(
    options: AcquireMicrosoftTodoAccessTokenOptions,
): Promise<string> {
    const grant = await requestMicrosoftDeviceCode(options)
    options.onDeviceCode?.(grant.prompt)
    return pollMicrosoftDeviceCodeToken({
        clientId: options.clientId,
        tenant: options.tenant,
        deviceCode: grant.deviceCode,
        intervalSeconds: grant.prompt.intervalSeconds,
        expiresInSeconds: grant.prompt.expiresInSeconds,
        fetchImpl: options.fetchImpl,
        baseUrl: options.baseUrl,
        sleep: options.sleep,
        now: options.now,
        requestTimeoutMs: options.requestTimeoutMs,
    })
}
