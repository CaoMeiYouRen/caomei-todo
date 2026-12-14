# 备份与本机恢复

> 版本：v1.1 │ 日期：2026-12-15
> 对应条目：M6.3.1；脚本：`scripts/backup-database.mjs`、`scripts/restore-database.mjs`。

## 1. 备份集

`pnpm db:backup -- <target.sqlite>` 生成：

| 产物 | 内容 |
| --- | --- |
| `<target>` | `VACUUM INTO` 生成的数据库快照 |
| `<target>.attachments/` | 附件目录副本（若存在；含 `avatars/` 用户头像） |
| `<target>.backgrounds/` | 列表背景目录副本（若存在） |
| `<target>.manifest.json` | 完整性、表计数（lists / tasks / steps / attachments）、附件与背景文件数、时间 |

备份默认拒绝已存在的目标；数据库源与目标相同、目标是 WAL / SHM 也会被拒绝。

## 2. 本机恢复四步

1. **停机**：停止应用进程，避免运行中的库被替换。
2. **备份**：`pnpm db:backup -- backups/<时间戳>.sqlite`，确认 manifest 的 `integrity` 为 `ok`。
3. **恢复**：
   ```bash
   pnpm db:restore -- backups/<时间戳>.sqlite --to ./data-restored [--force]
   ```
   目标目录会得到 `caomei-todo.sqlite`、`attachments/`、`list-backgrounds/` 与 `restore.manifest.json`；manifest 已改写为恢复后的目标路径并保留 `source`。
4. **校验**：对照命令输出与 manifest 的表计数；启动应用后抽查附件下载与列表背景。

## 3. 安全语义

- 恢复前先校验备份：`PRAGMA integrity_check`、必需表齐全、manifest 计数与文件数一致。
- 目标集（库 / 附件 / 背景 / manifest）已存在时默认拒绝，原目标字节不变；`--force` 会把旧目标改名为 `*.bak-<pid>-<时间戳>` 再换入。
- 目标目录残留 `<db>-wal` / `<db>-shm` 时视为目标已存在：默认拒绝；`--force` 会连同这两个文件一起移走，避免旧 WAL 帧污染新库。
- 附录 `dbRows` 必须同时包含 `lists` / `tasks` / `steps` / `attachments`，缺键或计数不一致都会在写入前拒绝。
- 恢复在目标目录内的临时目录组装并再次校验计数与抽样文件，成功后才换入；失败会清理临时目录。
- 自定义背景按 `storage_key` 相对路径重定位；预设背景不复制文件。

## 4. 限制

- 不做跨机器 / 跨版本自动迁移；只保证同一版本布局可恢复。
- 不做自动定时恢复；恢复必须人工触发。
- `--force` 的旧目标保留为 `.bak-*`，清理需人工确认。
