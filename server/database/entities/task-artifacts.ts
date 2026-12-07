import { EntitySchema } from 'typeorm'

export type ArtifactKind = 'url' | 'file' | 'summary' | 'diff'

export interface TaskArtifact {
    id: string
    taskId: string
    aiRunId: string | null
    kind: ArtifactKind
    label: string
    location: string
    metadata: string | null
    createdAt: string
}

export const TaskArtifactSchema = new EntitySchema<TaskArtifact>({
    name: 'TaskArtifact',
    tableName: 'task_artifacts',
    columns: {
        id: { type: 'text', primary: true },
        taskId: { type: 'text', name: 'task_id' },
        aiRunId: { type: 'text', name: 'ai_run_id', nullable: true },
        kind: { type: 'text' },
        label: { type: 'text' },
        location: { type: 'text' },
        metadata: { type: 'text', nullable: true },
        createdAt: { type: 'text', name: 'created_at' },
    },
    indices: [
        { name: 'idx_task_artifacts_task', columns: ['taskId', 'createdAt'] },
    ],
})
