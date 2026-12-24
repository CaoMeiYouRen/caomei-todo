import type { DataSource } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDataSource } from '../../../server/database'
import { createList, listLists } from '../../../server/services/lists'
import { createTask, getTask } from '../../../server/services/tasks'
import { createTag, setTaskTags } from '../../../server/services/tags'
import { buildSnapshot, pullChanges, pushOps } from '../../../server/services/sync'
import { subscribeSyncEvents } from '../../../server/services/sync/events'
import { createListInvite, redeemListInvite } from '../../../server/services/lists/invites'
import { copyList } from '../../../server/services/lists/copy'
import { uuidv7 } from '../../../server/utils/id'
import type { SyncOpInput } from '../../../shared/validation/sync'

let dataSource: DataSource
let defaultListId: string

beforeEach(async () => {
    dataSource = createDataSource('sqlite://:memory:')
    await dataSource.initialize()
    await dataSource.query('CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL)')
    await dataSource.runMigrations()
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-1'])
    await dataSource.query('INSERT INTO "user" ("id") VALUES (?)', ['user-2'])
    const lists = await listLists(dataSource, 'user-1')
    defaultListId = lists.lists[0]!.id
})

afterEach(async () => {
    await dataSource.destroy()
})

function op(overrides: Partial<SyncOpInput>): SyncOpInput {
    return {
        opId: uuidv7(),
        entity: 'task',
        action: 'update',
        entityId: uuidv7(),
        ...overrides,
    }
}

describe('增量同步', () => {
    it('普通 API 变更写入 pull，cursor 递增', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '同步任务' })
        const first = await pullChanges(dataSource, 'user-1', 0, 500)
        expect(first.changes.some((change) => change.entity === 'task' && change.entityId === task.id)).toBe(true)
        expect(first.cursor).toBeGreaterThan(0)

        const second = await pullChanges(dataSource, 'user-1', first.cursor, 500)
        expect(second.changes).toEqual([])
        expect(second.cursor).toBe(first.cursor)
    })

    it('复制列表后 pull 的任务 create 变更带可物化 payload', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '复制模板任务' })
        const copied = await copyList(dataSource, 'user-1', defaultListId, '同步副本')
        const changes = (await pullChanges(dataSource, 'user-1', 0, 500)).changes
        const taskCreate = changes.find((change) => change.entity === 'task'
            && change.op === 'create'
            && change.payload
            && (change.payload as { listId?: string }).listId === copied.list.id)
        expect(taskCreate).toBeTruthy()
        expect((taskCreate?.payload as { title?: string }).title).toBe(task.title)
    })

    it('按 opId 幂等，重复提交返回 duplicate', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '原任务' })
        const updateOp = op({
            action: 'update',
            entityId: task.id,
            baseVersion: task.version,
            payload: { title: '改名任务' },
        })
        const [first] = await pushOps(dataSource, 'user-1', [updateOp])
        expect(first?.status).toBe('applied')
        const updated = await getTask(dataSource, 'user-1', task.id)
        expect(updated.title).toBe('改名任务')

        const [duplicate] = await pushOps(dataSource, 'user-1', [updateOp])
        expect(duplicate?.status).toBe('duplicate')
        expect((await getTask(dataSource, 'user-1', task.id)).version).toBe(updated.version)
    })

    it('重复提交冲突 / 拒绝操作仍返回原状态，不伪装成 duplicate', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '冲突重放任务' })
        const conflictOp = op({ action: 'update', entityId: task.id, baseVersion: 999, payload: { title: '冲突重放' } })
        const [firstConflict] = await pushOps(dataSource, 'user-1', [conflictOp])
        expect(firstConflict?.status).toBe('conflict')
        const [secondConflict] = await pushOps(dataSource, 'user-1', [conflictOp])
        expect(secondConflict?.status).toBe('conflict')

        const rejectedOp = op({ action: 'update', entityId: task.id, baseVersion: task.version, payload: { title: '' } })
        const [firstRejected] = await pushOps(dataSource, 'user-1', [rejectedOp])
        expect(firstRejected?.status).toBe('rejected')
        const [secondRejected] = await pushOps(dataSource, 'user-1', [rejectedOp])
        expect(secondRejected?.status).toBe('rejected')
    })

    it('拒绝结果区分权限 / 不存在 / 参数无效', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '拒绝分类' })
        const [notFound] = await pushOps(dataSource, 'user-1', [op({
            action: 'update',
            entityId: 'missing-task',
            baseVersion: 0,
            payload: { title: '不存在' },
        })])
        expect(notFound?.code).toBe('not_found')

        const [invalid] = await pushOps(dataSource, 'user-1', [op({
            action: 'update',
            entityId: task.id,
            baseVersion: task.version,
            payload: { title: '' },
        })])
        expect(invalid?.code).toBe('invalid')

        const invite = await createListInvite(dataSource, 'user-1', defaultListId, { role: 'viewer' })
        await redeemListInvite(dataSource, 'user-2', invite.code)
        const [forbidden] = await pushOps(dataSource, 'user-2', [op({
            action: 'update',
            entityId: task.id,
            baseVersion: task.version,
            payload: { title: 'viewer 写入' },
        })])
        expect(forbidden?.code).toBe('forbidden')
    })

    it('版本落后返回 conflict 并给出服务端记录', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '任务' })
        const [result] = await pushOps(dataSource, 'user-1', [op({
            action: 'update',
            entityId: task.id,
            baseVersion: 999,
            payload: { title: '冲突更新' },
        })])
        expect(result?.status).toBe('conflict')
        expect(result?.result?.title).toBe('任务')
        expect((await getTask(dataSource, 'user-1', task.id)).title).toBe('任务')
    })

    it('离线创建使用客户端 ID，重复删除幂等', async () => {
        const id = uuidv7()
        const [created] = await pushOps(dataSource, 'user-1', [op({
            action: 'create',
            entityId: id,
            payload: { listId: defaultListId, title: '离线创建' },
        })])
        expect(created?.status).toBe('applied')
        expect(created?.result?.id).toBe(id)

        const deleteOp = op({ action: 'delete', entityId: id })
        const [deleted] = await pushOps(dataSource, 'user-1', [deleteOp])
        expect(deleted?.status).toBe('applied')
        const [again] = await pushOps(dataSource, 'user-1', [op({ action: 'delete', entityId: id })])
        expect(again?.status).toBe('applied')
    })

    it('拒绝他人任务与非法 payload', async () => {
        const task = await createTask(dataSource, 'user-1', defaultListId, { title: '私有' })
        const [foreign] = await pushOps(dataSource, 'user-2', [op({
            action: 'update',
            entityId: task.id,
            payload: { title: '越权' },
        })])
        expect(foreign?.status).toBe('rejected')

        const [invalid] = await pushOps(dataSource, 'user-1', [op({
            action: 'update',
            entityId: task.id,
            payload: { title: '' },
        })])
        expect(invalid?.status).toBe('rejected')
    })

    it('cursor 过期 / 落到未来时 pull 返回 410 要求 snapshot', async () => {
        await createTask(dataSource, 'user-1', defaultListId, { title: '游标任务一' })
        await createTask(dataSource, 'user-1', defaultListId, { title: '游标任务二' })
        await expect(pullChanges(dataSource, 'user-1', 99_999, 500)).rejects.toMatchObject({ statusCode: 410 })
        const first = await pullChanges(dataSource, 'user-1', 0, 500)
        expect(first.cursor).toBeGreaterThan(0)
        await dataSource.query('DELETE FROM change_log')
        await createTask(dataSource, 'user-1', defaultListId, { title: '游标任务三' })
        await dataSource.query('DELETE FROM change_log')
        await createTask(dataSource, 'user-1', defaultListId, { title: '游标任务四' })
        await expect(pullChanges(dataSource, 'user-1', first.cursor, 500)).rejects.toMatchObject({ statusCode: 410 })
        const snapshot = await buildSnapshot(dataSource, 'user-1')
        expect(snapshot.cursor).toBeGreaterThan(first.cursor)
        expect((await pullChanges(dataSource, 'user-1', snapshot.cursor, 500)).changes).toEqual([])
    })

    it('变更日志写入后广播同步信号（不携带实体内容）', async () => {
        let events = 0
        const unsubscribe = subscribeSyncEvents(() => {
            events += 1
        })
        try {
            await createTask(dataSource, 'user-1', defaultListId, { title: '广播任务' })
        } finally {
            unsubscribe()
        }
        expect(events).toBeGreaterThan(0)
    })

    it('全量快照包含列表、任务与标签', async () => {
        const second = await createList(dataSource, 'user-1', { name: '第二列表' })
        const task = await createTask(dataSource, 'user-1', second.id, { title: '快照任务' })
        const tag = await createTag(dataSource, 'user-1', { name: '快照标签' })
        await setTaskTags(dataSource, 'user-1', task.id, [tag.id])

        const snapshot = await buildSnapshot(dataSource, 'user-1')
        expect(snapshot.lists.map((list) => list.id)).toContain(second.id)
        expect(snapshot.tasks.find((item) => item.id === task.id)?.tags.map((item) => item.name)).toContain('快照标签')
    })
})
