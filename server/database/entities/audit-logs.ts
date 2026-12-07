import { EntitySchema } from 'typeorm'

export type AuditActorType = 'user' | 'agent' | 'system'

export interface AuditLog {
    id: string
    actorType: AuditActorType
    actorId: string | null
    action: string
    entity: string
    entityId: string | null
    at: string
    meta: string | null
}

export const AuditLogSchema = new EntitySchema<AuditLog>({
    name: 'AuditLog',
    tableName: 'audit_log',
    columns: {
        id: { type: 'text', primary: true },
        actorType: { type: 'text', name: 'actor_type' },
        actorId: { type: 'text', name: 'actor_id', nullable: true },
        action: { type: 'text' },
        entity: { type: 'text' },
        entityId: { type: 'text', name: 'entity_id', nullable: true },
        at: { type: 'text' },
        meta: { type: 'text', nullable: true },
    },
    indices: [
        { name: 'idx_audit_actor', columns: ['actorType', 'actorId', 'at'] },
        { name: 'idx_audit_entity', columns: ['entity', 'entityId', 'at'] },
    ],
})
