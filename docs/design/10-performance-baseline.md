# 1000 条任务性能基线与 VirtualList 结论

> 日期：2026-12-07 │ 阶段：M4.6.1 │ 结论：**1000 条以内继续使用普通 DOM 列表，不启用 VirtualList。**

## 1. 复现方式

```bash
pnpm bench:tasks
pnpm test:e2e tests/e2e/performance.spec.ts --project=chromium
```

- 服务端：`tests/perf/tasks-benchmark.spec.ts`，SQLite 内存库，1000 条任务，20 次 `listTasks`。
- 浏览器：`tests/e2e/performance.spec.ts`，Chromium，1440 × 900，1000 条任务首屏 + 12 次滚动采样。
- 原始结果：`artifacts/benchmarks/tasks-1000-server.json`、`tasks-1000-client.json`（gitignored）。

## 2. 结果（2026-12-07 本机）

| 指标 | 值 |
| --- | --- |
| 服务端查询 p50 | 7.1 ms |
| 服务端查询 p95 | 13.5 ms |
| JSON 载荷 | 434.9 KB |
| 首屏到 1000 行可见 | 1969 ms |
| 滚动帧间隔平均 | 19.5 ms |
| 滚动帧间隔 p95 | 52.2 ms |
| JS 堆 | 48.1 MB |

## 3. 结论

- 1000 条任务下首屏 < 2 s、滚动 p95 ≈ 52 ms（约 19 fps 最差帧），未出现明显卡顿；保持普通列表，避免引入虚拟列表带来的分组、拖拽与可访问性复杂度。
- 触发重新评估的条件（满足任一）：
  1. 单列表稳定超过 1500 条，且首屏 > 3 s；
  2. 目标低端机滚动 p95 > 80 ms；
  3. 引入分组虚拟列表后需同步处理 `data-density` 行高与 `measure()`（见 caomei-ui 评估 §5）。
- `CaomeiVirtualList` 已随 caomei-ui 1.6.0 提供；届时优先替换任务列表容器，不改任务行组件。

## 4. 边界

- 数值受本机 CPU 与 Chromium 版本影响，结论按相对回退判断；跨设备复测需记录设备与版本。
- 1000 条均为轻量任务（无长备注、无标签），重载荷场景需另测。
