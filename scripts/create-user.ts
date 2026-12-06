import { existsSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { closeDatabase } from '../server/database'
import { createUser } from '../server/services/auth/users'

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
            username: { type: 'string' },
            password: { type: 'string' },
        },
        allowPositionals: false,
    })

    let username = values.username?.trim()
    let password = values.password

    if (!username || !password) {
        if (!process.stdin.isTTY) {
            throw new Error('非交互环境请使用 --username 与 --password')
        }
        const readline = createInterface({ input: process.stdin, output: process.stdout })
        try {
            username ??= (await readline.question('用户名：')).trim()
            password ??= await readline.question('密码（输入可见，建议使用 --password 或环境变量）：')
        } finally {
            readline.close()
        }
    }

    if (!username || !password) {
        throw new Error('用户名与密码不能为空')
    }

    const user = await createUser({ username, password })
    console.info(`已创建用户 ${user.username}（${user.id}）`)
}

main()
    .catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : String(error))
        process.exitCode = 1
    })
    .finally(async () => {
        await closeDatabase()
    })
