import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { getEnv } from '../../shared/validation/env'
import { resolveSqlitePath } from '../database'
import { createAuthOptions } from './auth-config'

const env = getEnv()
const databasePath = resolveSqlitePath(env.DATABASE_URL)
if (databasePath !== ':memory:') {
    mkdirSync(dirname(databasePath), { recursive: true })
}

const database = new DatabaseSync(databasePath)
database.exec('PRAGMA journal_mode = WAL')
database.exec('PRAGMA foreign_keys = ON')

function countUsers(): number {
    try {
        const row = database.prepare('SELECT COUNT(*) AS count FROM "user"').get() as { count?: number } | undefined
        return Number(row?.count ?? 0)
    } catch {
        return 0
    }
}

export const auth = betterAuth(createAuthOptions(database, env))

export function closeAuthDatabase(): void {
    database.close()
}

export function isRegistrationAllowed(): boolean {
    return env.ALLOW_REGISTRATION || countUsers() === 0
}
