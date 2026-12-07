import { EntitySchema } from 'typeorm'

export type McpRequestStatus = 'pending' | 'succeeded' | 'failed'

export interface McpRequest {
    id: string
    agentId: string
    tool: string
    clientRequestId: string
    requestHash: string
    status: McpRequestStatus
    response: string | null
    lastError: string | null
    createdAt: string
    finishedAt: string | null
}

export const McpRequestSchema = new EntitySchema<McpRequest>({
    name: 'McpRequest',
    tableName: 'mcp_requests',
    columns: {
        id: { type: 'text', primary: true },
        agentId: { type: 'text', name: 'agent_id' },
        tool: { type: 'text' },
        clientRequestId: { type: 'text', name: 'client_request_id' },
        requestHash: { type: 'text', name: 'request_hash' },
        status: { type: 'text', default: 'pending' },
        response: { type: 'text', nullable: true },
        lastError: { type: 'text', name: 'last_error', nullable: true },
        createdAt: { type: 'text', name: 'created_at' },
        finishedAt: { type: 'text', name: 'finished_at', nullable: true },
    },
    uniques: [
        { name: 'uq_mcp_requests_key', columns: ['agentId', 'tool', 'clientRequestId'] },
    ],
})
