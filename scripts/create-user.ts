import { existsSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'

function loadDotEnv(): void {
    if (!existsSync('.env')) {
        return
    }
    for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) {
            continue
        }
        const index = trimmed.indexOf('=')
        if (index === -1) {
            continue
        }
        const key = trimmed.slice(0, index).trim()
        const value = trimmed.slice(index + 1).trim()
        process.env[key] ??= value
    }
}

async function main(): Promise<void> {
    loadDotEnv()
    const { values } = parseArgs({
        options: {
            email: { type: 'string' },
            password: { type: 'string' },
            name: { type: 'string' },
        },
        allowPositionals: false,
    })

    let email = values.email?.trim()
    let password = values.password
    let name = values.name?.trim()

    if (!email || !password || !name) {
        if (!process.stdin.isTTY) {
            throw new Error('非交互环境请使用 --email、--password 与 --name')
        }
        const readline = createInterface({ input: process.stdin, output: process.stdout })
        try {
            email ??= (await readline.question('邮箱：')).trim()
            name ??= (await readline.question('显示名称：')).trim()
            password ??= await readline.question('密码（输入可见，建议使用 --password）：')
        } finally {
            readline.close()
        }
    }

    if (!email || !password || !name) {
        throw new Error('邮箱、密码与显示名称不能为空')
    }

    const { auth, closeAuthDatabase } = await import('../server/utils/auth')
    const { getMigrations } = await import('better-auth/db/migration')
    try {
        const { runMigrations } = await getMigrations(auth.options)
        await runMigrations()
        const result = await auth.api.signUpEmail({
            body: { email, password, name },
        })
        const user = (result as { user?: { email?: string, id?: string } } | null)?.user
        console.info(`已创建用户 ${user?.email ?? email}（${user?.id ?? 'unknown'}）`)
    } finally {
        closeAuthDatabase()
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
})
