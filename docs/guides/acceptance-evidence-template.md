# 验收证据模板

> 版本：v1.0 │ 日期：2026-12-10
> 用于 [真实环境 runbook](./real-environment-runbook.md) 的截图 / 日志 / 计数归档；命名与结构可直接复制。

## 1. 目录结构

原始证据放 `artifacts/`（已 gitignore），摘要放 `docs/audits/`（入库）。

```text
artifacts/acceptance/<YYYY-MM-DD>-<item>/
├── README.md                 # 本次执行记录（复制 §4）
├── screen/                   # 截图
│   ├── <item>-<view>-<viewport>-<theme>.png
│   └── ...
├── logs/                     # 日志与命令输出
│   ├── <item>-<step>-<tool>.log
│   └── ...
├── counts/                   # 计数快照（JSON，便于比对）
│   ├── <item>-before.json
│   └── <item>-after.json
└── media/                    # 录屏 / 推送消息截图 / 外部服务回执
```

`<item>` 用 Backlog 编号小写（`b03`、`b15`……）；`<view>` 用页面标识（`home`、`task-detail`、`settings`）；`<viewport>` 用 `320x700` 这类宽×高；`<theme>` 用 `light` / `dark`。

## 2. 命名规则

| 类型 | 规则 | 示例 |
| --- | --- | --- |
| 截图 | `<item>-<view>-<viewport>-<theme>.png` | `b03-task-detail-390x844-dark.png` |
| 交互后截图 | 追加步骤序号 | `b03-drag-03-390x844-light.png` |
| 日志 | `<item>-<step>-<tool>.log` | `b17-soak-reminder.log` |
| 计数 | `<item>-<before\|after>.json` | `b15-after.json` |
| 外部回执 | `<item>-<channel>-<timestamp>.png` | `b19-telegram-20261210T120000.png` |

约定：只用小写与连字符；不带空格与中文；同一项重复执行时在目录名后加 `-r2`。

## 3. 采集命令

```bash
# 计数快照（列表 / 任务 / 步骤 / 附件 / 背景）
curl -s -H "Cookie: $SESSION" "$BASE/api/lists" > counts/lists.json
curl -s -H "Cookie: $SESSION" "$BASE/api/trash" > counts/trash.json

# 健康检查与 tick 连续性
curl -s "$BASE/api/health" | tee -a logs/b17-health.log

# 数据库与文件计数（源机 / 目标机各跑一次）
sqlite3 data/caomei-todo.sqlite "SELECT 'tasks', COUNT(*) FROM tasks UNION ALL SELECT 'lists', COUNT(*) FROM lists;"
find data/attachments -type f | wc -l
find data/list-backgrounds -type f | wc -l

# 通知与推送（Android 锁屏截图后）
adb exec-out screencap -p > media/b18-lockscreen.png
```

截图要求：整屏（含状态栏 / 地址栏），移动端为真实设备截图，不用模拟器；暗色与亮色各一张；涉及 i18n 时 zh-CN / en-US 各一张。

## 4. 执行记录（复制到 `artifacts/acceptance/<...>/README.md`）

```markdown
# <Bxx> <标题> 验收记录

- 日期：YYYY-MM-DD
- 执行人：
- 环境：设备 / 系统版本 / 浏览器版本 / 镜像 tag / 服务器时区
- 结论：Pass | Fail

## 覆盖项

| 步骤 | 观察项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | <观察项> | Pass | screen/b03-home-390x844-light.png |
| 2 | <观察项> | Fail | logs/b03-keyboard.log |

## 失败明细

- 现象：
- 复现步骤：
- 首次出现：本次 / <日期>
- 影响面：
- 处置：回 Backlog Bxx / 新条目 / 已修复（附提交）

## 计数比对

| 指标 | before | after | 结论 |
| --- | --- | --- | --- |
| tasks | 120 | 120 | 一致 |

## 备注

- 未覆盖项与原因：
```

## 5. 入库摘要

真实执行完成后，在 `docs/audits/<date>-<item>-acceptance.md` 写摘要，必须包含（与 [审计规范 §4](../standards/audit.md) 一致）：

1. 结论（Pass / Fail）与 audit-depth。
2. 覆盖矩阵（环境 × 必测项）。
3. Finding 表：位置 / 期望 / 实际 / 证据 / 修复方向 / 状态。
4. 关键实测值（计数、时延、内存）。
5. 未覆盖边界与残余风险。
6. 证据路径：指向 `artifacts/acceptance/<...>/`（不入库，仅登记路径）。

## 6. 相关文档

- [真实环境 runbook](./real-environment-runbook.md)
- [审计规范](../standards/audit.md)
