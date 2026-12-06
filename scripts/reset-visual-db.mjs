import { mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const dataDir = resolve(process.cwd(), 'data')
mkdirSync(dataDir, { recursive: true })
for (const name of ['caomei-todo-visual.sqlite', 'caomei-todo-visual.sqlite-wal', 'caomei-todo-visual.sqlite-shm']) {
    rmSync(resolve(dataDir, name), { force: true })
}
