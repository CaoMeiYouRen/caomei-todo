import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createAuthOptions, isDisabledFlag, isUserDisabled } from '../../../server/utils/auth-config'

const testEnv = {
    APP_URL: 'http://127.0.0.1:3000',
    SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    ALLOW_REGISTRATION: false,
    AUTH_RATE_LIMIT_MAX: 100,
    AUTH_SIGNUP_RATE_LIMIT_MAX: 20,
}

function cookieFromHeaders(headers: Headers): string {
    const setCookie = headers.get('set-cookie') ?? ''
    return setCookie
        .split(/,(?=[^;]+=)/)
        .map((part) => part.split(';', 1)[0]?.trim())
        .filter(Boolean)
        .join('; ')
}

function legacySchemaSql(): string {
    return `
        CREATE TABLE "user" (
            "id" text not null primary key, "name" text not null, "email" text not null unique,
            "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null
        );
        CREATE TABLE "session" (
            "id" text not null primary key, "expiresAt" date not null, "token" text not null unique,
            "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text,
            "userId" text not null references "user" ("id") on delete cascade
        );
        CREATE TABLE "account" (
            "id" text not null primary key, "accountId" text not null, "providerId" text not null,
            "userId" text not null references "user" ("id") on delete cascade, "accessToken" text,
            "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date,
            "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null
        );
        CREATE TABLE "verification" (
            "id" text not null primary key, "identifier" text not null, "value" text not null,
            "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null
        );
    `
}

let root: string
let databasePath: string

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'caomei-auth-disabled-'))
    databasePath = join(root, 'auth.sqlite')
})

afterEach(async () => {
    await rm(root, { recursive: true, force: true })
})

describe('better-auth 禁用状态持久化与登录拦截', () => {
    it('旧库迁移自动补充 disabled 列且保留既有用户，默认值为 false', async () => {
        const db = new DatabaseSync(databasePath)
        db.exec(legacySchemaSql())
        db.prepare(
            `INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
             VALUES (?, ?, ?, 1, NULL, ?, ?)`,
        ).run('legacy-user', 'Legacy', 'legacy@example.com', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')

        const auth = betterAuth(createAuthOptions(db, { ...testEnv, ALLOW_REGISTRATION: true }))
        const { runMigrations } = await getMigrations(auth.options)
        await runMigrations()

        const columns = db.prepare('PRAGMA table_info("user")').all() as Array<{ name: string }>
        expect(columns.map((column) => column.name)).toContain('disabled')
        const legacy = db.prepare('SELECT "id" AS id, "disabled" AS disabled FROM "user" WHERE "id" = ?').get('legacy-user') as {
            id: string
            disabled: number
        }
        expect(legacy).toEqual({ id: 'legacy-user', disabled: 0 })
        expect(isUserDisabled(db, 'legacy-user')).toBe(false)

        const signUpBody = { email: 'new@example.com', password: 'password-1234', name: 'New User', disabled: true }
        const signUp = await auth.api.signUpEmail({
            body: signUpBody as { email: string, password: string, name: string },
        })
        expect(signUp.user.email).toBe('new@example.com')
        expect((signUp.user as { disabled?: boolean }).disabled).toBe(false)
        expect(isUserDisabled(db, signUp.user.id)).toBe(false)
        expect(isDisabledFlag(true)).toBe(true)
        expect(isDisabledFlag(1)).toBe(true)
        expect(isDisabledFlag('1')).toBe(true)
        expect(isDisabledFlag('true')).toBe(true)
        expect(isDisabledFlag(false)).toBe(false)
        expect(isDisabledFlag(0)).toBe(false)
        expect(isDisabledFlag('false')).toBe(false)
        expect(isDisabledFlag(null)).toBe(false)
        db.close()
    })

    it('禁用用户登录失败，既有会话在撤销后失效，启用后可重新登录', async () => {
        const db = new DatabaseSync(databasePath)
        db.exec('PRAGMA foreign_keys = ON')
        const auth = betterAuth(createAuthOptions(db, testEnv))
        const { runMigrations } = await getMigrations(auth.options)
        await runMigrations()

        const signUp = await auth.api.signUpEmail({
            body: { email: 'probe@example.com', password: 'password-1234', name: 'Probe' },
        })
        const userId = signUp.user.id
        const signIn = await auth.api.signInEmail({
            body: { email: 'probe@example.com', password: 'password-1234' },
            returnHeaders: true,
        }) as { headers: Headers, response: { token?: string } }
        const cookie = cookieFromHeaders(signIn.headers)
        expect(cookie).not.toBe('')

        const before = await auth.api.getSession({ headers: new Headers({ cookie }) })
        expect(before?.user.email).toBe('probe@example.com')
        expect((before?.user as { disabled?: boolean }).disabled).toBe(false)

        await expect(auth.api.updateUser({
            body: { name: 'Probe', disabled: true } as { name?: string },
            headers: new Headers({ cookie }),
        })).rejects.toMatchObject({ status: 'BAD_REQUEST' })
        expect(isUserDisabled(db, userId)).toBe(false)

        db.prepare('UPDATE "user" SET "disabled" = 1 WHERE "id" = ?').run(userId)
        expect(isUserDisabled(db, userId)).toBe(true)

        const residualSession = await auth.api.getSession({ headers: new Headers({ cookie }) })
        expect((residualSession?.user as { disabled?: boolean }).disabled).toBe(true)

        await expect(auth.api.signInEmail({
            body: { email: 'probe@example.com', password: 'password-1234' },
        })).rejects.toMatchObject({ status: 'FORBIDDEN' })

        db.prepare('DELETE FROM "session" WHERE "userId" = ?').run(userId)
        const revoked = await auth.api.getSession({ headers: new Headers({ cookie }) })
        expect(revoked).toBeNull()

        db.prepare('UPDATE "user" SET "disabled" = 0 WHERE "id" = ?').run(userId)
        expect(isUserDisabled(db, userId)).toBe(false)
        const again = await auth.api.signInEmail({
            body: { email: 'probe@example.com', password: 'password-1234' },
        })
        expect(again.token).toBeTruthy()
        db.close()
    })
})
