<template>
    <aside class="task-detail" aria-label="任务详情">
        <div class="task-detail__head">
            <h2>任务详情</h2>
            <button
                type="button"
                class="icon-button"
                aria-label="关闭详情"
            >
                ×
            </button>
        </div>

        <label class="detail-field" for="detail-title">
            <span>标题</span>
            <CaomeiInput id="detail-title" model-value="准备 M0 验收" />
        </label>

        <section class="detail-section">
            <h3>步骤 <span class="detail-count">2/5</span></h3>
            <p>整理验收清单 · 跑通健康检查 · 补充截图</p>
        </section>

        <label class="detail-field" for="detail-notes">
            <span>备注</span>
            <CaomeiTextarea
                id="detail-notes"
                model-value="先完成 M0 可推进条目，再进入 M1 核心 CRUD。"
                :rows="3"
            />
        </label>

        <section class="detail-section">
            <h3>计划</h3>
            <dl class="detail-list">
                <div>
                    <dt>到期</dt>
                    <dd>今天 18:00</dd>
                </div>
                <div>
                    <dt>提醒</dt>
                    <dd>提前 30 分钟</dd>
                </div>
                <div>
                    <dt>重复</dt>
                    <dd>不重复</dd>
                </div>
            </dl>
        </section>

        <div class="task-detail__footer">
            <CaomeiButton variant="primary" block>
                保存
            </CaomeiButton>
            <CaomeiButton variant="ghost" tone="danger">
                删除
            </CaomeiButton>
        </div>
    </aside>
</template>

<style scoped lang="scss">
.task-detail {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 20px;
    border: 1px solid var(--caomei-color-border);
    border-radius: var(--caomei-radius-lg);
    background: var(--caomei-color-bg);
}

.task-detail__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.task-detail__head h2 {
    margin: 0;
    font-size: 18px;
    line-height: 1.4;
}

.icon-button {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font-size: 24px;
}

.detail-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
    font-weight: 500;
}

.detail-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.detail-section h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
}

.detail-section p {
    margin: 0;
    color: var(--caomei-color-text-muted);
    font-size: 14px;
}

.detail-count {
    color: var(--caomei-color-text-muted);
    font-weight: 400;
}

.detail-list {
    display: grid;
    gap: 8px;
    margin: 0;
}

.detail-list div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
}

.detail-list dt {
    color: var(--caomei-color-text-muted);
}

.detail-list dd {
    margin: 0;
}

.task-detail__footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: auto;
}

@media (width <= 767px) {
    .icon-button {
        width: 44px;
        height: 44px;
    }
}
</style>
