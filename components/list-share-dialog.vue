<template>
    <CaomeiDialog
        :open="open"
        title="共享列表"
        size="md"
        @update:open="emit('update:open', $event)"
    >
        <div class="list-share">
            <p
                v-if="error"
                class="list-share__error"
                role="alert"
            >
                {{ error }}
            </p>

            <section class="list-share__section" aria-labelledby="list-share-members">
                <h2 id="list-share-members" class="list-share__title">
                    成员
                </h2>
                <p v-if="loadingMembers" class="list-share__hint">
                    正在加载成员…
                </p>
                <ul v-else class="list-share__members">
                    <li
                        v-for="member in members"
                        :key="member.userId"
                        class="list-share__member"
                    >
                        <div class="list-share__member-text">
                            <strong>{{ member.name || member.email || member.userId }}</strong>
                            <span>{{ member.email || '未提供邮箱' }}</span>
                        </div>
                        <span v-if="member.role === 'owner'" class="list-share__role">拥有者</span>
                        <template v-else>
                            <CaomeiSelect
                                v-if="isOwner"
                                :model-value="member.role"
                                :options="roleOptions"
                                class="list-share__role-select"
                                @update:model-value="(value) => changeRole(member, String(value))"
                            />
                            <span v-else class="list-share__role">{{ roleLabel(member.role) }}</span>
                            <CaomeiButton
                                v-if="isOwner"
                                size="sm"
                                variant="ghost"
                                tone="danger"
                                @click="removeMember(member)"
                            >
                                移除
                            </CaomeiButton>
                        </template>
                    </li>
                </ul>
            </section>

            <section
                v-if="isOwner"
                class="list-share__section"
                aria-labelledby="list-share-invites"
            >
                <h2 id="list-share-invites" class="list-share__title">
                    邀请码
                </h2>
                <div class="list-share__invite-form">
                    <label class="list-share__field">
                        <span>角色</span>
                        <CaomeiSelect v-model="inviteRole" :options="roleOptions" />
                    </label>
                    <CaomeiButton
                        variant="primary"
                        :loading="creating"
                        @click="createInvite"
                    >
                        生成邀请码
                    </CaomeiButton>
                </div>
                <p
                    v-if="createdCode"
                    class="list-share__code"
                    role="status"
                >
                    邀请码：<code>{{ createdCode }}</code>
                    <CaomeiButton
                        size="sm"
                        variant="ghost"
                        @click="copyCode"
                    >
                        复制
                    </CaomeiButton>
                </p>
                <p class="list-share__hint">
                    邀请码一次性使用，可撤销；明文只在生成时显示一次。
                </p>

                <ul v-if="invites.length" class="list-share__invites">
                    <li
                        v-for="invite in invites"
                        :key="invite.id"
                        class="list-share__invite"
                    >
                        <span>{{ roleLabel(invite.role) }}</span>
                        <span>{{ inviteStatus(invite) }}</span>
                        <CaomeiButton
                            v-if="!invite.usedAt && !invite.revokedAt"
                            size="sm"
                            variant="ghost"
                            @click="revokeInvite(invite)"
                        >
                            撤销
                        </CaomeiButton>
                    </li>
                </ul>
            </section>
        </div>
    </CaomeiDialog>
</template>

<script setup lang="ts">
import type { ListInviteDto, ListMemberDto, ListRole, ListShareRole, TodoListSummary } from '~~/shared/types/lists'

const props = defineProps<{
    open: boolean
    list: TodoListSummary
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const members = ref<ListMemberDto[]>([])
const invites = ref<ListInviteDto[]>([])
const loadingMembers = ref(false)
const creating = ref(false)
const error = ref('')
const inviteRole = ref<ListShareRole>('editor')
const createdCode = ref('')

const isOwner = computed(() => props.list.role === 'owner')
const roleOptions = [
    { label: '可编辑', value: 'editor' },
    { label: '只读', value: 'viewer' },
]

function roleLabel(role: ListRole): string {
    if (role === 'owner') {
        return '拥有者'
    }
    return role === 'editor' ? '可编辑' : '只读'
}

function inviteStatus(invite: ListInviteDto): string {
    if (invite.usedAt) {
        return '已使用'
    }
    if (invite.revokedAt) {
        return '已撤销'
    }
    if (invite.expiresAt && invite.expiresAt <= new Date().toISOString()) {
        return '已过期'
    }
    return '未使用'
}

async function load(): Promise<void> {
    if (!props.open) {
        return
    }
    error.value = ''
    loadingMembers.value = true
    try {
        members.value = await $fetch<ListMemberDto[]>(`/api/lists/${props.list.id}/members`)
        invites.value = isOwner.value
            ? await $fetch<ListInviteDto[]>(`/api/lists/${props.list.id}/invites`)
            : []
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? '加载共享信息失败'
    } finally {
        loadingMembers.value = false
    }
}

async function changeRole(member: ListMemberDto, role: string): Promise<void> {
    if (role === 'owner') {
        return
    }
    error.value = ''
    try {
        await $fetch(`/api/lists/${props.list.id}/members/${member.userId}`, {
            method: 'PUT',
            body: { role },
        })
        await load()
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? '更新角色失败'
    }
}

async function removeMember(member: ListMemberDto): Promise<void> {
    error.value = ''
    try {
        await $fetch(`/api/lists/${props.list.id}/members/${member.userId}`, { method: 'DELETE' })
        await load()
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? '移除成员失败'
    }
}

async function createInvite(): Promise<void> {
    error.value = ''
    creating.value = true
    try {
        const result = await $fetch<{ invite: ListInviteDto, code: string }>(`/api/lists/${props.list.id}/invites`, {
            method: 'POST',
            body: { role: inviteRole.value },
        })
        createdCode.value = result.code
        await load()
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? '创建邀请码失败'
    } finally {
        creating.value = false
    }
}

async function revokeInvite(invite: ListInviteDto): Promise<void> {
    error.value = ''
    try {
        await $fetch(`/api/lists/${props.list.id}/invites/${invite.id}`, { method: 'DELETE' })
        await load()
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? '撤销邀请码失败'
    }
}

async function copyCode(): Promise<void> {
    if (!createdCode.value || !import.meta.client) {
        return
    }
    try {
        await navigator.clipboard.writeText(createdCode.value)
    } catch {
        // 剪贴板不可用时用户仍可手动选中复制。
    }
}

watch(() => props.open, (open) => {
    if (open) {
        createdCode.value = ''
        void load()
    }
})
</script>

<style scoped lang="scss">
.list-share {
    display: flex;
    flex-direction: column;
    gap: 20px;
}

.list-share__section {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.list-share__title {
    margin: 0;
    font-size: 15px;
    line-height: 1.4;
}

.list-share__hint {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
    line-height: 18px;
}

.list-share__error {
    margin: 0;
    color: var(--caomei-color-danger);
    font-size: 13px;
}

.list-share__members,
.list-share__invites {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.list-share__member,
.list-share__invite {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 8px 10px;
    border: 1px solid var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
}

.list-share__member-text {
    display: flex;
    min-width: 0;
    flex: 1 1 auto;
    flex-direction: column;
}

.list-share__member-text strong {
    overflow: hidden;
    font-size: 14px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.list-share__member-text span {
    overflow: hidden;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.list-share__role {
    flex: 0 0 auto;
    color: var(--caomei-color-text-muted);
    font-size: 13px;
}

.list-share__role-select {
    width: 110px;
}

.list-share__invite-form {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    flex-wrap: wrap;
}

.list-share__field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
}

.list-share__code {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--caomei-radius-md);
    background: var(--caomei-color-bg-elevated);
    font-size: 13px;
    overflow-wrap: anywhere;
}

.list-share__code code {
    font-family: var(--caomei-font-mono, monospace);
}

@media (width <= 480px) {
    .list-share__member {
        flex-wrap: wrap;
    }

    .list-share__role-select {
        width: 100%;
    }
}
</style>
