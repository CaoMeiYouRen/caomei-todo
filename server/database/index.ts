import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DataSource } from 'typeorm'
import { getEnv } from '../../shared/validation/env'
import { AttachmentSchema, AgentSchema, AiRunSchema, AuditLogSchema, ListGroupSchema, ListInviteSchema, ListMemberSchema, McpRequestSchema, NotificationChannelSchema, PushSubscriptionSchema, ReminderFireSchema, ReminderSchema, ReminderTestLogSchema, ShareNotificationEventSchema, UserPreferenceSchema, TagSchema, TaskArtifactSchema, TaskAssignmentSchema, TaskOccurrenceSchema, TaskSchema, TaskStepSchema, TaskTagSchema, TodoListSchema } from './entities'
import { CreateListSharingSchema1798500000000 } from './migrations/create-list-sharing-schema'
import { AddChangeLogListId1798600000000 } from './migrations/add-change-log-list-id'
import { AddChangeLogAtIndex1799000000000 } from './migrations/add-change-log-at-index'
import { CreateShareNotificationSchema1798700000000 } from './migrations/create-share-notification-schema'
import { CreateAttachmentTable1798800000000 } from './migrations/create-attachment-schema'
import { AddListBackgroundKey1798900000000 } from './migrations/add-list-background-key'
import { AddListSortMode1796900000000 } from './migrations/add-list-sort-mode'
import { CreateAgentSchema1797800000000 } from './migrations/create-agent-schema'
import { CreateAiRunSchema1798000000000 } from './migrations/create-ai-run-schema'
import { CreateArtifactSchema1798100000000 } from './migrations/create-artifact-schema'
import { CreateAssignmentSchema1797900000000 } from './migrations/create-assignment-schema'
import { CreateAuditLogSchema1798300000000 } from './migrations/create-audit-log-schema'
import { CreateMcpRequestSchema1798200000000 } from './migrations/create-mcp-request-schema'
import { AddReminderRetry1797300000000 } from './migrations/add-reminder-retry'
import { AddTagDeletedAt1797000000000 } from './migrations/add-tag-deleted-at'
import { CreateChannelSchema1797500000000 } from './migrations/create-channel-schema'
import { CreatePushSchema1797400000000 } from './migrations/create-push-schema'
import { CreateReminderSchema1797200000000 } from './migrations/create-reminder-schema'
import { CreateReminderTestLog1797600000000 } from './migrations/create-reminder-test-log'
import { RebuildNotificationChannels1797700000000 } from './migrations/rebuild-notification-channels'
import { CreateSyncSchema1797100000000 } from './migrations/create-sync-schema'
import { AddTaskSourceUid1798400000000 } from './migrations/add-task-source-uid'
import { AddTaskStepDeletedAt1796800000000 } from './migrations/add-step-deleted-at'
import { CreateTaskSchema1796700000000 } from './migrations/create-task-schema'
import { DropLegacyAuth1796600000000 } from './migrations/drop-legacy-auth'

let dataSourcePromise: Promise<DataSource> | null = null

/**
 * 把 sqlite:// URL 转为本地路径。
 *
 * 支持 sqlite://:memory:、sqlite:///data/app.sqlite（绝对）与 sqlite://./data/app.sqlite（相对）。
 */
export function resolveSqlitePath(databaseUrl: string): string {
    const raw = databaseUrl.slice('sqlite://'.length)
    if (!raw) {
        throw new Error('DATABASE_URL 缺少 SQLite 路径')
    }
    if (raw === ':memory:') {
        return raw
    }
    return raw.startsWith('/') ? raw : resolve(process.cwd(), raw)
}

export function createDataSource(databaseUrl: string): DataSource {
    const database = resolveSqlitePath(databaseUrl)
    if (database !== ':memory:') {
        mkdirSync(dirname(database), { recursive: true })
    }
    return new DataSource({
        type: 'better-sqlite3',
        database,
        entities: [AgentSchema, TaskAssignmentSchema, AiRunSchema, TaskArtifactSchema, McpRequestSchema, AuditLogSchema, ListGroupSchema, TodoListSchema, AttachmentSchema, ListMemberSchema, ListInviteSchema, TaskSchema, TaskStepSchema, TagSchema, TaskTagSchema, TaskOccurrenceSchema, ReminderSchema, ReminderFireSchema, PushSubscriptionSchema, NotificationChannelSchema, ReminderTestLogSchema, UserPreferenceSchema, ShareNotificationEventSchema],
        migrations: [DropLegacyAuth1796600000000, CreateTaskSchema1796700000000, AddTaskStepDeletedAt1796800000000, AddListSortMode1796900000000, AddTagDeletedAt1797000000000, CreateSyncSchema1797100000000, CreateReminderSchema1797200000000, AddReminderRetry1797300000000, CreatePushSchema1797400000000, CreateChannelSchema1797500000000, CreateReminderTestLog1797600000000, RebuildNotificationChannels1797700000000, CreateAgentSchema1797800000000, CreateAssignmentSchema1797900000000, CreateAiRunSchema1798000000000, CreateArtifactSchema1798100000000, CreateMcpRequestSchema1798200000000, CreateAuditLogSchema1798300000000, AddTaskSourceUid1798400000000, CreateListSharingSchema1798500000000, AddChangeLogListId1798600000000, CreateShareNotificationSchema1798700000000, CreateAttachmentTable1798800000000, AddListBackgroundKey1798900000000, AddChangeLogAtIndex1799000000000],
        migrationsTableName: 'migrations',
        synchronize: false,
        migrationsRun: false,
        logging: false,
        prepareDatabase(db: { pragma: (source: string) => unknown }) {
            db.pragma('journal_mode = WAL')
            db.pragma('foreign_keys = ON')
            db.pragma('busy_timeout = 5000')
        },
    })
}

/**
 * 获取（并初始化）应用数据源；失败时不缓存 rejected promise，便于重试与测试。
 */
export function getDataSource(): Promise<DataSource> {
    if (!dataSourcePromise) {
        const env = getEnv()
        const dataSource = createDataSource(env.DATABASE_URL)
        dataSourcePromise = dataSource.initialize()
            .then(async (initialized) => {
                await initialized.runMigrations()
                return initialized
            })
            .catch((error: unknown) => {
                dataSourcePromise = null
                throw error
            })
    }
    return dataSourcePromise
}

export async function closeDatabase(): Promise<void> {
    if (!dataSourcePromise) {
        return
    }
    const dataSource = await dataSourcePromise
    dataSourcePromise = null
    await dataSource.destroy()
}
