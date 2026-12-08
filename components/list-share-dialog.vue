<template>
    <CaomeiDialog
        :open="open"
        :title="t('share.title')"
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
                    {{ t('share.members') }}
                </h2>
                <p v-if="loadingMembers" class="list-share__hint">
                    {{ t('share.loadingMembers') }}
                </p>
                <ul v-else class="list-share__members">
                    <li
                        v-for="member in members"
                        :key="member.userId"
                        class="list-share__member"
                    >
                        <div class="list-share__member-text">
                            <strong>{{ member.name || member.email || member.userId }}</strong>
                            <span>{{ member.email || t('share.noEmail') }}</span>
                        </div>
                        <span v-if="member.role === 'owner'" class="list-share__role">{{ t('share.roleOwner') }}</span>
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
                                {{ t('share.remove') }}
                            </CaomeiButton>
                        </template>
                    </li>
                </ul>
            </section>

            <section
                class="list-share__section"
                aria-labelledby="list-share-activity"
            >
                <h2 id="list-share-activity" class="list-share__title">
                    {{ t('share.activity') }}
                </h2>
                <p v-if="activityLoading && activities.length === 0" class="list-share__hint">
                    {{ t('share.loadingActivity') }}
                </p>
                <p v-else-if="activities.length === 0" class="list-share__hint">
                    {{ t('share.noActivity') }}
                </p>
                <ul v-else class="list-share__activities">
                    <li
                        v-for="item in activities"
                        :key="item.id"
                        class="list-share__activity"
                    >
                        <span class="list-share__activity-text">
                            <strong>{{ item.actorName || t('share.memberFallback') }}</strong>
                            {{ activityLabel(item.action) }}
                        </span>
                        <time class="list-share__activity-time" :datetime="item.at">{{ activityTime(item.at) }}</time>
                    </li>
                </ul>
                <CaomeiButton
                    v-if="activityHasMore"
                    size="sm"
                    variant="ghost"
                    :loading="activityLoading"
                    @click="loadMoreActivity"
                >
                    {{ t('share.loadMore') }}
                </CaomeiButton>
            </section>

            <section
                v-if="isOwner"
                class="list-share__section"
                aria-labelledby="list-share-invites"
            >
                <h2 id="list-share-invites" class="list-share__title">
                    {{ t('share.invites') }}
                </h2>
                <div class="list-share__invite-form">
                    <label class="list-share__field">
                        <span>{{ t('share.role') }}</span>
                        <CaomeiSelect v-model="inviteRole" :options="roleOptions" />
                    </label>
                    <CaomeiButton
                        variant="primary"
                        :loading="creating"
                        @click="createInvite"
                    >
                        {{ t('share.createInvite') }}
                    </CaomeiButton>
                </div>
                <p
                    v-if="createdCode"
                    class="list-share__code"
                    role="status"
                >
                    {{ t('share.inviteCode') }}<code>{{ createdCode }}</code>
                    <CaomeiButton
                        size="sm"
                        variant="ghost"
                        @click="copyCode"
                    >
                        {{ t('share.copy') }}
                    </CaomeiButton>
                </p>
                <p class="list-share__hint">
                    {{ t('share.inviteHint') }}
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
                            {{ t('share.revoke') }}
                        </CaomeiButton>
                    </li>
                </ul>
            </section>
        </div>
    </CaomeiDialog>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: 'global' })
import type { ListActivityDto, ListInviteDto, ListMemberDto, ListRole, ListShareRole, TodoListSummary } from '~~/shared/types/lists'

const props = defineProps<{
    open: boolean
    list: TodoListSummary
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const members = ref<ListMemberDto[]>([])
const invites = ref<ListInviteDto[]>([])
const activities = ref<ListActivityDto[]>([])
const activityLoading = ref(false)
const activityOffset = ref(0)
const activityHasMore = ref(false)
const loadingMembers = ref(false)
const creating = ref(false)
const error = ref('')
const inviteRole = ref<ListShareRole>('editor')
const createdCode = ref('')

const isOwner = computed(() => props.list.role === 'owner')
const roleOptions = [
    { label: t('share.roleEditor'), value: 'editor' },
    { label: t('share.roleViewer'), value: 'viewer' },
]

function roleLabel(role: ListRole): string {
    if (role === 'owner') {
        return t('share.roleOwner')
    }
    return role === 'editor' ? t('share.roleEditor') : t('share.roleViewer')
}

const ACTIVITY_PAGE = 20

function activityLabel(action: string): string {
    const labels: Record<string, string> = {
        task_create: t('share.actionCreate'),
        task_complete: t('share.actionComplete'),
        task_delete: t('share.actionDelete'),
        list_member_update: t('share.actionRole'),
        list_member_remove: t('share.actionRemove'),
        list_invite_create: t('share.actionInviteCreate'),
        list_invite_revoke: t('share.actionInviteRevoke'),
        list_invite_redeem: t('share.actionJoin'),
    }
    return labels[action] ?? action
}

const { dateTime } = useAppDate()

function activityTime(at: string): string {
    return dateTime(at)
}

async function loadActivity(offset = 0): Promise<void> {
    activityLoading.value = true
    try {
        const page = await $fetch<ListActivityDto[]>(`/api/lists/${props.list.id}/activity`, {
            query: { limit: ACTIVITY_PAGE, offset },
        })
        activities.value = offset === 0
            ? page
            : [...activities.value, ...page.filter((item) => !activities.value.some((existing) => existing.id === item.id))]
        activityOffset.value = offset + page.length
        activityHasMore.value = page.length === ACTIVITY_PAGE
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? t('share.loadActivityFailed')
    } finally {
        activityLoading.value = false
    }
}

function loadMoreActivity(): void {
    void loadActivity(activityOffset.value)
}

function inviteStatus(invite: ListInviteDto): string {
    if (invite.usedAt) {
        return t('share.used')
    }
    if (invite.revokedAt) {
        return t('share.revoked')
    }
    if (invite.expiresAt && invite.expiresAt <= new Date().toISOString()) {
        return t('share.expired')
    }
    return t('share.unused')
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
        await loadActivity(0)
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? t('share.loadFailed')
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
        error.value = (reason as { statusMessage?: string }).statusMessage ?? t('share.updateFailed')
    }
}

async function removeMember(member: ListMemberDto): Promise<void> {
    error.value = ''
    try {
        await $fetch(`/api/lists/${props.list.id}/members/${member.userId}`, { method: 'DELETE' })
        await load()
    } catch (reason) {
        error.value = (reason as { statusMessage?: string }).statusMessage ?? t('share.removeFailed')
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
        error.value = (reason as { statusMessage?: string }).statusMessage ?? t('share.createInviteFailed')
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
        error.value = (reason as { statusMessage?: string }).statusMessage ?? t('share.revokeFailed')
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
.list-share__invites,
.list-share__activities {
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

.list-share__activity {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    padding: 6px 2px;
    border-bottom: 1px solid var(--caomei-color-border);
    font-size: 13px;
}

.list-share__activity:last-child {
    border-bottom: 0;
}

.list-share__activity-text {
    min-width: 0;
    overflow-wrap: anywhere;
}

.list-share__activity-text strong {
    font-weight: 600;
}

.list-share__activity-time {
    flex: 0 0 auto;
    color: var(--caomei-color-text-muted);
    font-size: 12px;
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
