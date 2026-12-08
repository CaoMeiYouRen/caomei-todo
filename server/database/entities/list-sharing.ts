import { EntitySchema } from 'typeorm'
import type { ListRole, ListShareRole } from '../../../shared/types/lists'

export type { ListRole } from '../../../shared/types/lists'
export type ListPrincipalType = 'user' | 'agent'

export interface ListMember {
    listId: string
    principalType: ListPrincipalType
    principalId: string
    role: ListRole
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface ListInvite {
    id: string
    listId: string
    codeHash: string
    role: ListShareRole
    createdBy: string
    expiresAt: string | null
    revokedAt: string | null
    usedAt: string | null
    usedBy: string | null
    createdAt: string
    updatedAt: string
}

export const ListMemberSchema = new EntitySchema<ListMember>({
    name: 'ListMember',
    tableName: 'list_members',
    columns: {
        listId: { type: 'text', name: 'list_id', primary: true },
        principalType: { type: 'text', name: 'principal_type', primary: true },
        principalId: { type: 'text', name: 'principal_id', primary: true },
        role: { type: 'text', default: 'viewer' },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
        deletedAt: { type: 'text', name: 'deleted_at', nullable: true },
    },
    indices: [
        { name: 'idx_list_members_list', columns: ['listId', 'deletedAt'] },
        { name: 'idx_list_members_principal', columns: ['principalType', 'principalId', 'deletedAt'] },
    ],
})

export const ListInviteSchema = new EntitySchema<ListInvite>({
    name: 'ListInvite',
    tableName: 'list_invites',
    columns: {
        id: { type: 'text', primary: true },
        listId: { type: 'text', name: 'list_id' },
        codeHash: { type: 'text', name: 'code_hash' },
        role: { type: 'text', default: 'viewer' },
        createdBy: { type: 'text', name: 'created_by' },
        expiresAt: { type: 'text', name: 'expires_at', nullable: true },
        revokedAt: { type: 'text', name: 'revoked_at', nullable: true },
        usedAt: { type: 'text', name: 'used_at', nullable: true },
        usedBy: { type: 'text', name: 'used_by', nullable: true },
        createdAt: { type: 'text', name: 'created_at' },
        updatedAt: { type: 'text', name: 'updated_at' },
    },
    indices: [
        { name: 'idx_list_invites_list', columns: ['listId', 'usedAt'] },
        { name: 'idx_list_invites_creator', columns: ['createdBy'] },
    ],
    uniques: [
        { name: 'uq_list_invites_code_hash', columns: ['codeHash'] },
    ],
})
