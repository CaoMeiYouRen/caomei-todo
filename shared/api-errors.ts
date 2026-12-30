export interface ApiErrorEntry {
    code: string
    en: string
}

interface MessagePattern {
    regex: RegExp
    code: string
    en: string
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function exact(message: string, code: string, en: string): MessagePattern {
    return { regex: new RegExp(`^${escapeRegex(message)}$`), code, en }
}

/**
 * 把 `${...}` / `{...}` 模板转成捕获组；英文用 {0}、{1} 引用。
 */
function template(source: string, code: string, en: string): MessagePattern {
    const parts = source.split(/\$\{[^}]+\}|\{[^}]+\}/)
    const regex = new RegExp(`^${parts.map(escapeRegex).join('(.+?)')}$`)
    return { regex, code, en }
}

const PATTERNS: MessagePattern[] = [
    exact('请先登录', 'unauthorized', 'Please sign in'),
    exact('同步游标已过期，请重新拉取快照', 'sync_cursor_expired', 'Sync cursor expired; reload the snapshot'),
    exact('任务不存在', 'task_not_found', 'Task not found'),
    exact('列表不存在', 'list_not_found', 'List not found'),
    exact('分组不存在', 'group_not_found', 'Group not found'),
    exact('标签不存在或不属于当前用户', 'tag_not_found', 'Tag not found or not yours'),
    exact('标签不能重复', 'tag_duplicate', 'Duplicate tag'),
    exact('背景不存在', 'background_not_found', 'Background not found'),
    exact('Agent 不存在', 'agent_not_found', 'Agent not found'),
    exact('运行记录不存在', 'run_not_found', 'Run not found'),
    exact('运行记录已结束', 'run_finished', 'Run already finished'),
    exact('指派记录不存在', 'assignment_not_found', 'Assignment not found'),
    exact('任务没有进行中的指派', 'assignment_missing', 'Task has no active assignment'),
    exact('任务未指派给该 agent', 'assignment_mismatch', 'Task is not assigned to this agent'),
    exact('只有 blocked_on_agent 的任务可以报告失败', 'invalid_task_state', 'Only blocked_on_agent tasks can report failure'),
    exact('请求冲突，请重试', 'request_conflict', 'Request conflict, please retry'),
    exact('同一请求正在处理中', 'request_in_flight', 'The same request is already in progress'),
    exact('同一个 clientRequestId 不能用于不同的请求参数', 'idempotency_conflict', 'clientRequestId cannot be reused with different parameters'),
    exact('尝试过于频繁，请稍后再试', 'rate_limited', 'Too many attempts, please try again later'),
    exact('agent 请求过于频繁', 'agent_rate_limited', 'Agent requests are too frequent'),
    exact('无效的 agent token', 'invalid_agent_token', 'Invalid agent token'),
    exact('缺少 agent ID', 'missing_agent_id', 'Missing agent ID'),
    exact('缺少任务 ID', 'missing_task_id', 'Missing task ID'),
    exact('缺少任务或产出物 ID', 'missing_artifact_id', 'Missing task or artifact ID'),
    exact('缺少任务或提醒 ID', 'missing_reminder_id', 'Missing task or reminder ID'),
    exact('缺少任务或附件 ID', 'missing_attachment_id', 'Missing task or attachment ID'),
    exact('缺少分组 ID', 'missing_group_id', 'Missing group ID'),
    exact('缺少列表 ID', 'missing_list_id', 'Missing list ID'),
    exact('缺少列表或成员 ID', 'missing_member_id', 'Missing list or member ID'),
    exact('缺少列表或邀请 ID', 'missing_invite_id', 'Missing list or invite ID'),
    exact('缺少投递 ID', 'missing_delivery_id', 'Missing delivery ID'),
    exact('投递记录分页参数无效', 'delivery_pagination_invalid', 'Invalid delivery pagination parameters'),
    exact('缺少标签 ID', 'missing_tag_id', 'Missing tag ID'),
    exact('缺少步骤 ID', 'missing_step_id', 'Missing step ID'),
    exact('缺少运行记录 ID', 'missing_run_id', 'Missing run ID'),
    exact('缺少通道 ID', 'missing_channel_id', 'Missing channel ID'),
    exact('缺少模型，无法计算成本', 'missing_model', 'Missing model; cost cannot be calculated'),
    exact('缺少文件', 'missing_file', 'Missing file'),
    exact('任务 ID 重复', 'duplicate_task_id', 'Duplicate task ID'),
    exact('列表 ID 重复', 'duplicate_list_id', 'Duplicate list ID'),
    exact('导入包与现有数据 ID 冲突，请先清空或更换导入包', 'import_id_conflict', 'Import IDs conflict with existing data; clear data or choose another package'),
    exact('导入包包含他人的共享列表，请重新导出仅含本人列表的备份', 'import_shared_list', 'Import contains shared lists; export only lists you own'),
    exact('没有可用的列表', 'no_list_available', 'No list available'),
    exact('没有找到可导入的 VTODO', 'no_vtodo', 'No importable VTODO found'),
    exact('未知的智能清单', 'unknown_smart_list', 'Unknown smart list'),
    exact('时区无效', 'invalid_timezone', 'Invalid time zone'),
    exact('搜索词最多 200 个字符', 'search_too_long', 'Search term must be at most 200 characters'),
    exact('单个附件不能超过 20MB', 'attachment_too_large', 'Attachment must be at most 20MB'),
    exact('AI 指派中的任务不能改为人类指派', 'assignment_agent_lock', 'Tasks assigned to an agent cannot be reassigned to a human'),
    exact('Agent 已禁用', 'agent_disabled', 'Agent is disabled'),
    exact('账号已被禁用，请联系维护者', 'user_disabled', 'Account is disabled; contact the maintainer'),
    exact('URL 产出物只接受 http / https', 'artifact_url_scheme', 'URL artifacts must use http or https'),
    exact('URL 产出物格式无效', 'artifact_url_invalid', 'Invalid URL artifact'),
    exact('不支持的文件类型', 'unsupported_file_type', 'Unsupported file type'),
    exact('不能修改列表拥有者的角色', 'owner_role_fixed', 'The list owner role cannot be changed'),
    exact('不能移除列表拥有者', 'owner_cannot_remove', 'The list owner cannot be removed'),
    exact('产出物不存在', 'artifact_not_found', 'Artifact not found'),
    exact('产出物文件不存在', 'artifact_file_missing', 'Artifact file not found'),
    exact('仅手动排序模式支持拖拽排序', 'manual_sort_required', 'Drag sorting is only available in manual sort mode'),
    exact('仅支持 JPEG / PNG / WebP 背景图', 'unsupported_background_type', 'Only JPEG / PNG / WebP backgrounds are supported'),
    exact('任务 ID 已存在', 'task_id_exists', 'Task ID already exists'),
    exact('任务不是重复任务', 'task_not_recurring', 'Task is not recurring'),
    exact('任务尚未指派', 'task_not_assigned', 'Task is not assigned'),
    exact('任务已经指派过，请使用重新指派', 'task_already_assigned', 'Task is already assigned; use reassign'),
    exact('任务未删除', 'task_not_deleted', 'Task is not deleted'),
    exact('任务没有可驳回的指派', 'assignment_not_rejectable', 'Task has no assignment to reject'),
    exact('任务顺序包含不属于该列表的任务', 'reorder_foreign_task', 'Task order contains tasks outside this list'),
    exact('任务顺序包含重复项', 'reorder_duplicate', 'Task order contains duplicates'),
    exact('你已是该列表成员', 'already_member', 'You are already a member of this list'),
    exact('你已是该列表的拥有者', 'already_owner', 'You already own this list'),
    exact('包含不存在或无权使用的标签', 'invalid_tags', 'Contains missing or unauthorized tags'),
    exact('包含不存在或无权操作的任务', 'invalid_tasks', 'Contains missing or unauthorized tasks'),
    exact('只有 awaiting_human 的任务可以驳回', 'reject_invalid_state', 'Only awaiting_human tasks can be rejected'),
    exact('只有 blocked_on_agent 或 awaiting_human 的任务可以重新指派', 'reassign_invalid_state', 'Only blocked_on_agent or awaiting_human tasks can be reassigned'),
    exact('只有 file 产出物可以下载', 'artifact_not_file', 'Only file artifacts can be downloaded'),
    exact('只有 todo 状态的任务可以指派', 'assign_invalid_state', 'Only todo tasks can be assigned'),
    exact('只能指派给该列表的成员', 'assignee_not_member', 'Tasks can only be assigned to list members'),
    exact('可恢复的列表不存在', 'restorable_list_missing', 'Restorable list not found'),
    exact('已存在同名标签', 'tag_name_exists', 'A tag with this name already exists'),
    exact('成员不存在', 'member_not_found', 'Member not found'),
    exact('成员角色只能是 editor 或 viewer', 'invalid_member_role', 'Member role must be editor or viewer'),
    exact('推送通道不存在', 'channel_not_found', 'Notification channel not found'),
    exact('提醒不存在', 'reminder_not_found', 'Reminder not found'),
    exact('文件不能为空', 'file_empty', 'File cannot be empty'),
    exact('文件产出物必须使用相对路径', 'artifact_relative_path', 'File artifacts must use a relative path'),
    exact('文件产出物路径越界', 'artifact_path_escape', 'File artifact path escapes the artifact directory'),
    exact('未知的批量操作', 'unknown_batch_action', 'Unknown batch action'),
    exact('标签不存在', 'tag_not_found', 'Tag not found'),
    exact('步骤不存在', 'step_not_found', 'Step not found'),
    exact('没有权限操作该任务', 'task_forbidden', 'You do not have permission to modify this task'),
    exact('没有权限操作该列表', 'list_forbidden', 'You do not have permission to modify this list'),
    exact('没有权限操作该步骤', 'step_forbidden', 'You do not have permission to modify this step'),
    exact('目标列表不存在', 'target_list_missing', 'Target list not found'),
    exact('相对提醒不能设置绝对时间', 'relative_reminder_absolute', 'Relative reminders cannot set an absolute time'),
    exact('相对提醒需要 offsetSeconds', 'relative_reminder_offset', 'Relative reminders require offsetSeconds'),
    exact('绝对时间提醒不能设置偏移量', 'absolute_reminder_offset', 'Absolute reminders cannot set an offset'),
    exact('绝对时间提醒需要 absoluteAt', 'absolute_reminder_time', 'Absolute reminders require absoluteAt'),
    exact('同一时间已有提醒，可在该提醒上增减渠道', 'reminder_duplicate_slot', 'A reminder already exists at this time; edit it to change channels'),
    exact('背景 key 无效', 'background_key_invalid', 'Invalid background key'),
    exact('背景图不能为空', 'background_empty', 'Background image cannot be empty'),
    exact('背景图不能超过 5MB', 'background_too_large', 'Background image must be at most 5MB'),
    exact('背景路径无效', 'background_path_invalid', 'Invalid background path'),
    exact('缺少用户 ID', 'missing_user_id', 'Missing user ID'),
    exact('用户 ID 无效', 'invalid_user_id', 'Invalid user ID'),
    exact('昵称不能为空', 'profile_name_required', 'Display name is required'),
    exact('昵称不能超过 50 个字符', 'profile_name_too_long', 'Display name must be at most 50 characters'),
    exact('头像不能为空', 'avatar_empty', 'Avatar cannot be empty'),
    exact('仅支持 JPEG / PNG / WebP 头像', 'unsupported_avatar_type', 'Only JPEG / PNG / WebP avatars are supported'),
    exact('头像不存在', 'avatar_not_found', 'Avatar not found'),
    exact('该列表的未使用邀请码过多，请先撤销旧邀请', 'invite_too_many', 'Too many unused invites; revoke old invites first'),
    exact('邀请码不存在', 'invite_not_found', 'Invite not found'),
    exact('邀请码已撤销', 'invite_revoked', 'Invite has been revoked'),
    exact('邀请码已被使用', 'invite_used', 'Invite has already been used'),
    exact('邀请码已被使用，无法撤销', 'invite_used_cannot_revoke', 'Invite has been used and cannot be revoked'),
    exact('邀请码已过期', 'invite_expired', 'Invite has expired'),
    exact('邀请码无效', 'invite_invalid', 'Invalid invite code'),
    exact('邀请码有效期过长', 'invite_ttl_too_long', 'Invite validity period is too long'),
    exact('邀请码角色无效', 'invite_role_invalid', 'Invalid invite role'),
    exact('重复规则无效', 'rrule_invalid', 'Invalid recurrence rule'),
    exact('附件不存在', 'attachment_not_found', 'Attachment not found'),
    exact('附件文件不存在', 'attachment_file_missing', 'Attachment file not found'),
    exact('单个列表最多复制 1000 个任务', 'list_copy_limit', 'A list can contain at most 1000 tasks when copying'),
    exact('上传需要 Content-Length', 'content_length_required', 'Content-Length is required'),
    exact('CRON_SECRET 未配置', 'cron_not_configured', 'CRON_SECRET is not configured'),
    exact('无效的 CRON_SECRET', 'cron_unauthorized', 'Invalid CRON_SECRET'),
    exact('未配置 ENCRYPTION_KEY', 'encryption_not_configured', 'ENCRYPTION_KEY is not configured'),
    exact('MCP_TOKEN_PEPPER 未配置', 'mcp_pepper_not_configured', 'MCP_TOKEN_PEPPER is not configured'),
    exact('Web Push 未配置 VAPID 密钥', 'vapid_not_configured', 'VAPID keys are not configured'),
    exact('MCP HTTP 生产环境必须使用 HTTPS（localhost 例外）', 'https_required', 'MCP HTTP requires HTTPS in production (localhost excepted)'),
    exact('limit 必须是 1–100 的整数', 'invalid_limit', 'limit must be an integer between 1 and 100'),
    exact('offset 必须是非负整数', 'invalid_offset', 'offset must be a non-negative integer'),
    exact('today 需为 YYYY-MM-DD', 'invalid_today', 'today must be YYYY-MM-DD'),
    exact('month 需为 YYYY-MM', 'invalid_month', 'month must be YYYY-MM'),
    exact('请求参数无效', 'validation_error', 'Invalid request parameters'),
    exact('任务参数无效', 'validation_error', 'Invalid task parameters'),
    exact('操作失败', 'request_failed', 'Request failed'),
    exact('未知错误', 'unknown_error', 'Unknown error'),
    template('头像不能超过 ${size}MB', 'avatar_too_large', 'Avatar must be at most {0}MB'),
    template('agent 缺少 ${scope} 权限', 'agent_forbidden', 'Agent lacks {0} permission'),
    template('agent 不能把任务从 ${from} 迁移到 ${to}', 'invalid_transition', 'Agent cannot move task from {0} to {1}'),
    template('不允许从 ${from} 迁移到 ${to}', 'invalid_transition', 'Transition from {0} to {1} is not allowed'),
    template('上次请求失败：${message}', 'previous_request_failed', 'Previous request failed: {0}'),
    template('任务 ${task.title} 引用了不存在的列表', 'invalid_export_reference', 'Task {0} references a missing list'),
    template('任务 ${task.title} 引用了不存在的标签', 'invalid_export_reference', 'Task {0} references a missing tag'),
    template('列表 ${list.name} 引用了不存在的分组', 'invalid_export_reference', 'List {0} references a missing group'),
]

/**
 * 把面向前端的中文错误消息映射为稳定 code 与英文文案；未命中返回 null。
 */
export function translateApiError(message: string): ApiErrorEntry | null {
    for (const pattern of PATTERNS) {
        const match = pattern.regex.exec(message)
        if (!match) {
            continue
        }
        let en = pattern.en
        for (const [index, value] of match.slice(1).entries()) {
            // 捕获值若仍是中文（例如内层错误），不拼进英文文案。
            en = en.replaceAll(`{${index}}`, /[\u4e00-\u9fff]/.test(value) ? '' : value)
        }
        return { code: pattern.code, en }
    }
    return null
}

/**
 * 按状态码回退通用英文，保证 en-US 下不直接展示中文 message。
 */
export function fallbackApiError(statusCode: number): ApiErrorEntry {
    if (statusCode === 401) {
        return { code: 'unauthorized', en: 'Please sign in' }
    }
    if (statusCode === 403) {
        return { code: 'forbidden', en: 'You do not have permission to do that' }
    }
    if (statusCode === 404) {
        return { code: 'not_found', en: 'Not found' }
    }
    if (statusCode === 429) {
        return { code: 'rate_limited', en: 'Too many requests, please try again later' }
    }
    if (statusCode >= 400 && statusCode < 500) {
        return { code: 'validation_error', en: 'Invalid request parameters' }
    }
    return { code: 'request_failed', en: 'Request failed' }
}
