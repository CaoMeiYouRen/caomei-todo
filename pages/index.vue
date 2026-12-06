<template>
    <div class="home-page page-shell">
        <section class="list-pane" aria-label="任务列表">
            <TaskListHeader
                title="我的一天"
                emoji="☀️"
                :count="tasks.length"
            />

            <div class="task-list" role="list">
                <TaskRow
                    v-for="task in tasks"
                    :key="task.id"
                    v-bind="task"
                    @toggle="toggleTask(task.id)"
                />
            </div>

            <button
                type="button"
                class="add-task"
                @click="addTask"
            >
                ＋ 添加任务
            </button>
        </section>

        <TaskDetailPanel class="detail-pane" />
    </div>
</template>

<script setup lang="ts">
useHead({ title: '我的一天 · caomei-todo' })

interface DemoTasks {
    id: number
    title: string
    completed: boolean
    steps?: string
    due?: string
    overdue?: boolean
    important?: boolean
}

const tasks = ref<DemoTasks[]>([
    {
        id: 1,
        title: '整理 M0 验收清单',
        completed: false,
        steps: '2/5',
        due: '今天',
        important: true,
    },
    {
        id: 2,
        title: '跑通健康检查与登录闭环',
        completed: false,
        due: '今天',
    },
    {
        id: 3,
        title: '补充移动端视觉基线',
        completed: true,
    },
])

let nextId = 4

function toggleTask(id: number): void {
    const task = tasks.value.find((item) => item.id === id)
    if (task) {
        task.completed = !task.completed
    }
}

function addTask(): void {
    tasks.value.push({
        id: nextId,
        title: '新任务',
        completed: false,
    })
    nextId += 1
}
</script>

<style scoped lang="scss">
.home-page {
    display: grid;
    max-width: 1100px;
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 24px;
    align-items: start;
}

.list-pane {
    width: 100%;
    max-width: 680px;
    min-width: 0;
}

.task-list {
    display: flex;
    flex-direction: column;
    padding: 8px 0;
}

.add-task {
    width: 100%;
    min-height: 48px;
    margin-top: 8px;
    padding: 8px 16px;
    border: 1px dashed var(--caomei-color-control-border);
    border-radius: var(--caomei-radius-md);
    background: transparent;
    color: var(--caomei-color-text-muted);
    cursor: pointer;
    font: inherit;
    text-align: left;
}

.add-task:hover {
    background: var(--caomei-color-bg-elevated);
    color: var(--caomei-color-text);
}

@media (width <= 1279px) {
    .home-page {
        grid-template-columns: minmax(0, 1fr);
        max-width: 680px;
    }

    .detail-pane {
        display: none;
    }
}

@media (width <= 767px) {
    .home-page {
        padding-top: 8px;
    }
}
</style>
