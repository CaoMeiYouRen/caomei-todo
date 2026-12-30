# 部署指南（Docker / 自托管 Node）

> 版本：v1.6 │ 日期：2026-12-23
> 适用范围：一期单实例 SQLite 部署，Docker Compose 为主、Node 直跑为备选。
> 相关：[README 部署段](../../README.md#-部署) · [技术架构 §14](../design/02-architecture.md#14-部署) · [备份与本机恢复](../design/13-backup-restore.md) · [真实环境 runbook](./real-environment-runbook.md)

## 0. 部署前体检

| 项 | 要求 |
| --- | --- |
| 实例数 | **只能 1 个**。一期 SQLite 单文件，不支持多副本或滚动更新 |
| 数据盘 | 本地磁盘；不要放 NFS / SMB / 网络盘。`/data` 必须持久化且可写 |
| 域名与 TLS | 生产必须 HTTPS；`APP_URL` 与浏览器地址栏的 origin 完全一致 |
| 资源 | 建议 1 vCPU / 1GB RAM 起步；附件、备份和 AI 产出物另算磁盘 |
| 构建 | 生产只拉取预构建镜像，不在服务器上构建；本地开发 / CI 才构建 |
| 端口 | 3000 只给反向代理访问，不要直接暴露公网 |
| 时钟 | 主机开启 NTP。业务时间存 UTC，`TZ` 只影响进程日志与时区显示 |
| 备份 | 升级前手动备份；当前**没有内置自动备份**，需要宿主机 cron / systemd timer |

**当前不适用**：Vercel、Cloudflare Workers 等 Serverless 平台，以及多副本 / 只读根文件系统 / 共享 SQLite 的部署方式。一期依赖本地 SQLite、本地附件目录和常驻 cron。

## 1. 快速开始（Docker Compose）

### 1.1 准备代码与配置

```bash
git clone https://github.com/CaoMeiYouRen/caomei-todo.git
cd caomei-todo
cp .env.example .env
```

编辑 `.env`，至少设置：

```dotenv
APP_URL=https://todo.example.com
SESSION_SECRET=<至少 32 字符的随机值>
CRON_SECRET=<至少 16 字符的随机值>
```

生成随机值：

```bash
openssl rand -base64 48   # SESSION_SECRET
openssl rand -base64 24   # CRON_SECRET
openssl rand -base64 32   # ENCRYPTION_KEY / MCP_TOKEN_PEPPER
```

`.env` 同时用于 Compose 变量替换和容器环境注入。`docker-compose.yml` 的 `environment` 会覆盖 `.env` 中的同名值，因此 `.env` 里本机开发用的 `NODE_ENV=development`、`DATABASE_URL=sqlite://./data/...` 不会覆盖容器内的生产配置。如果改用 `.env.production` 等其他文件名，需要同时修改 `env_file` 路径和 `docker compose --env-file` 参数。

### 1.2 准备数据目录

容器以 UID/GID `1001` 运行；bind mount 已存在的目录不会自动改属主。首次启动前先授权：

```bash
mkdir -p data
sudo chown -R 1001:1001 data
```

如果不做这一步，启动迁移会因 `EACCES` 失败。也可以改用 named volume，让 Docker 按镜像内 `/data` 的属主初始化。

### 1.3 拉取镜像并启动

Compose 默认使用预构建镜像 `caomeiyouren/caomei-todo:latest`，可用 `CAOMEI_TODO_IMAGE` 覆盖镜像名 / tag：

```bash
docker compose pull
docker compose up -d
docker compose ps
curl -fsS http://127.0.0.1:3000/api/health
```

正常返回类似：

```json
{"status":"ok","db":"up","lastTickAt":null}
```

首次启动会自动执行 TypeORM migration；数据库为空时建表。`lastTickAt` 在第一次 cron tick 之前为 `null`，等 1–2 分钟后再看。

### 1.4 创建首用户

打开 `https://todo.example.com/register` 注册第一个账号。**空库时首用户始终允许注册**，即使 `ALLOW_REGISTRATION=false`；在 `ALLOW_REGISTRATION=false` 下，首用户创建后注册即关闭。

如果不想在公网暴露注册窗口，可以先停机用源码仓库创建：

```bash
docker compose stop server cron
DATABASE_URL=sqlite:///srv/caomei-todo/data/caomei-todo.sqlite \
SESSION_SECRET='<与部署相同>' \
APP_URL='https://todo.example.com' \
pnpm user:create --email admin@example.com --password 'change-me-please' --name Admin
docker compose start server cron
```

`pnpm user:create` 需要源码仓库和 Node.js，运行时镜像里没有这个脚本。也可以先把 3000 端口限制在 `127.0.0.1`，通过 SSH 隧道完成首用户注册，再开放反向代理。

### 1.4.1 维护者 CLI（只读盘点）

无 SMTP / 无管理后台时，可用维护者 CLI 只读盘点本地账号（仅用户元数据与会话计数，不输出密码哈希、token 或任务正文）：

```bash
pnpm user:list --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:show --user admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:list --json
```

完整命令、输出字段、退出码、安全确认契约与 WAL 只读快照边界见 [维护者 CLI 指南](./user-maintenance.md)。当前已支持只读盘点、禁用 / 启用 / 撤销会话、重置密码（`--password-stdin`）、软删除（`user:delete` 禁用并撤销会话，保留任务 / 附件数据，可经 `user:enable` 恢复）以及 2026-12-29 授权的匿名化（`--anonymize`，保留任务 / 附件、移除身份与凭据）与物理清理（`--purge`，不可逆）；匿名化 / 物理清理必须先软删除，并显式 `--apply --confirm --backup <path>`（写入前自动创建备份集，默认 dry-run），详见指南 §4.1 的保留策略、文件删除与回滚说明。

### 1.5 本地构建（可选）

生产不需要在服务器上构建。需要验证本地代码时，叠加 build 覆盖文件：

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

本地构建产出 `caomeiyouren/caomei-todo:local`，不会覆盖默认的远端镜像 tag。

### 1.6 自动部署（GitHub Actions → Jenkins）

`master` 代码改动触发 `docker.yml` 构建并发布多架构镜像；merge 作业在镜像校验与 README 同步后，会触发 Jenkins 主站任务 `caomei-todo`，传入本次 `caomeiyouren/caomei-todo:sha-<短提交>` 镜像参数。也可以在 Actions 中手动触发 `Publish Docker Image`（`workflow_dispatch`）。

- 仓库需配置 secrets：`JENKINS_URL`（Jenkins 根地址）、`JENKINS_TOKEN`（触发用户凭据）、`JENKINS_JOB_TOKEN`（job token）。
- 若 Jenkins job 不在根路径，`JENKINS_URL` 应按实际 job 路径配置，并同步调整工作流中的 job 路径。

## 2. 环境变量

### 2.1 核心项

| 变量 | 必填 | 默认 / 约束 | 说明 |
| --- | --- | --- | --- |
| `SESSION_SECRET` | 启动必需 | ≥32 字符 | better-auth 会话签名密钥；缺失时启动失败 |
| `APP_URL` | 生产必需 | 默认 `http://localhost:3000` | 外部访问 origin；必须与地址栏一致，建议根路径、无尾斜杠 |
| `DATABASE_URL` | Docker 已内置 | `sqlite:///data/caomei-todo.sqlite` | 一期只接受 `sqlite://`；三斜杠表示绝对路径 |
| `CRON_SECRET` | 用提醒 / 维护时必需 | ≥16 字符 | `/api/internal/tick` 的 Bearer 密钥；Compose 用 `:?` 强制 |
| `ALLOW_REGISTRATION` | 建议显式设置 | 默认 `false` | 首用户之后是否允许继续注册 |

### 2.2 功能项

| 变量 | 何时需要 | 约束 / 默认 | 说明 |
| --- | --- | --- | --- |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | 使用 Web Push | subject 必须是 `mailto:` 或 `https:` | 用 `npx web-push generate-vapid-keys` 生成；三项必须同时配置 |
| `ENCRYPTION_KEY` | 使用外部通知通道 | ≥16 字符 | 通道配置 AES-256-GCM 加密密钥；缺失时保存 / 读取通道返回 503 |
| `MCP_TOKEN_PEPPER` | 使用 agent / MCP | ≥32 字符 | agent token 的 HMAC pepper；缺失时创建 / 校验 token 返回 503 |
| `MCP_HTTP_BASE` | 通常不用改 | 缺省用 `APP_URL` | MCP HTTP 调用自身 REST 的基址；容器内可保持 `http://localhost:3000` |
| `AI_PRICING_JSON` | 覆盖模型单价 | 空 | JSON 形如 `{"models":{"claude-sonnet-4-5":{"inputPerMillion":3,"outputPerMillion":15}}}` |
| `AGENT_RATE_LIMIT_PER_MINUTE` | 调整 agent 限流 | 默认 `120` | 每个 agent 每分钟 MCP 调用上限 |
| `AUTH_RATE_LIMIT_MAX` / `AUTH_SIGNUP_RATE_LIMIT_MAX` | 调整登录限流 | 默认 `100` / `5` | 单位：次 / 分钟 |

可选项不使用对应功能时，保留 `.env.example` 的占位值或删除整行；不要写成空字符串。`ENCRYPTION_KEY=` / `MCP_TOKEN_PEPPER=` 会触发 min 长度校验并导致启动失败。

### 2.3 路径与保留期

| 变量 | 默认（Docker） | 说明 |
| --- | --- | --- |
| `ATTACHMENTS_DIR` | `/data/attachments` | 任务附件；Compose 固定为 `/data` 下绝对路径 |
| `AVATARS_DIR` | `/data/attachments/avatars` | 用户头像；默认放在附件目录下，随附件一起备份 |
| `AVATAR_MAX_SIZE_MB` | `5` | 头像上传上限（1–20 MB）；前端提示与客户端预校验跟随该值 |
| `ARTIFACTS_DIR` | `/data/artifacts` | agent 产出物；只能引用该目录内的相对路径 |
| `LIST_BACKGROUNDS_DIR` | `/data/list-backgrounds` | 列表自定义背景 |
| `MARKDOWN_MIRROR_PATH` | `/data/tasks.md` | 每日 Markdown 镜像；生产留空会回落到容器内 `./data/tasks.md`（不持久），Docker 部署请固定 `/data/tasks.md` |
| `ATTACHMENT_RETENTION_DAYS` | `30` | 过期附件清理 |
| `TRASH_RETENTION_DAYS` | `30` | 回收站物理清理 |
| `CHANGE_LOG_RETENTION_DAYS` | `90` | 同步 `change_log` 按时间保留天数；默认 90、最短 7、上限 3650，非法值回退 90（旧 cursor 仍按 `410 → snapshot` 契约处理） |
| `TZ` | `Asia/Shanghai` | 仅影响进程本地时间与日志 |
| `LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error`；`info` 记录 API 访问与推送投递，`debug` 额外包含轮询 / 健康检查成功请求 |

### 2.4 密钥轮换的影响

| 变量 | 轮换后果 |
| --- | --- |
| `SESSION_SECRET` | 所有用户会话失效，需要重新登录 |
| `ENCRYPTION_KEY` | 已有外部通道配置无法解密，需要重新录入 |
| `MCP_TOKEN_PEPPER` | 所有 agent token 失效，需要重新创建 |
| `VAPID_*` | 已有 Web Push 订阅失效，用户需要重新订阅 |
| `CRON_SECRET` | 服务端与 cron 必须同时更新并重启 |

这些密钥不要随手更换；更换前先评估影响并备份。

## 3. 反向代理与 HTTPS

### 3.1 Caddy

```caddyfile
todo.example.com {
    encode zstd gzip

    request_body {
        max_size 25MB
    }

    reverse_proxy 127.0.0.1:3000 {
        # 覆盖为真实客户端 IP，避免多值 X-Forwarded-For
        header_up X-Forwarded-For {remote_host}
    }
}
```

Caddy 会自动申请证书，并设置 `Host` / `X-Forwarded-Proto`。

### 3.2 Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name todo.example.com;

    ssl_certificate     /etc/letsencrypt/live/todo.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/todo.example.com/privkey.pem;

    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        # 覆盖而不是追加，避免客户端伪造多值 XFF
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_read_timeout 300s;
    }
}
```

要点：

- `APP_URL` 必须与外部 origin 一致；反向代理必须保留 `Host`，并传 `X-Forwarded-Proto: https`（MCP HTTP 会检查协议）。
- 附件上限 20MB、列表背景上限 5MB、头像默认 5MB（`AVATAR_MAX_SIZE_MB` 可配至 20MB）；`client_max_body_size` 至少 25m。
- better-auth 从单值 `X-Forwarded-For` 解析客户端 IP；服务入口会保留反向代理写入的值，缺失时用连接地址补齐（直接访问容器端口也能限流）。用 `$proxy_add_x_forwarded_for` 追加多个 IP 时仍会退回共享限流桶，建议像上面一样覆盖为真实客户端 IP。
- 把 Compose 的端口改为 `127.0.0.1:3000:3000`，或用防火墙只放行反向代理，不要让 3000 直接暴露公网。

## 4. 数据卷与权限

`/data` 下通常包含：

```text
/data
├── caomei-todo.sqlite        # SQLite 主库（WAL 模式下还有 -wal / -shm）
├── attachments/              # 任务附件
│   └── avatars/              # 用户头像（随附件备份）
├── list-backgrounds/         # 列表背景
├── artifacts/                # agent 产出物
└── tasks.md                  # 每日 Markdown 镜像（若启用）
```

容器以 UID/GID `1001` 运行。使用 bind mount 时必须保证宿主机目录属于 `1001:1001`；使用 named volume 时 Docker 会按镜像内 `/data` 初始化属主。

不要把 SQLite 放到 NFS / SMB / 网络盘；WAL 模式在网络文件系统上不可靠。也不要把宿主机的 `./data` 同时挂给多个容器或进程写入。

## 5. 提醒 cron 与监控

Compose 自带 `cron` 服务，每分钟调用：

```bash
curl -fsS -X POST \
  -H "Authorization: Bearer $CRON_SECRET" \
  http://server:3000/api/internal/tick
```

如果不用 Compose cron，可以在宿主机 cron / systemd timer 中调用公网地址：

```bash
curl -fsS -X POST \
  -H "Authorization: Bearer $CRON_SECRET" \
  https://todo.example.com/api/internal/tick
```

`tick` 不只是提醒：它还负责重复任务物化、失败重试、邀请清理、共享通知、附件清理、孤儿背景清理、回收站物理清理和每日 Markdown 镜像。没有 cron，提醒和这些维护都会停。

监控：

```bash
curl -fsS https://todo.example.com/api/health
```

`lastTickAt` 应该持续更新；超过 3 分钟没有变化就应告警。Docker 自带的 healthcheck 只检查进程与数据库，不检查 cron 是否还在跑，建议额外加一个 uptime 探针。

长时间提醒稳定性可以用 `pnpm reminder:soak -- --hours 72 --interval 60` 在本机或源码仓库跑。

## 6. 备份与恢复

### 6.1 备份内容

至少包括：

- SQLite 数据库（用 `sqlite3 .backup` 或 `VACUUM INTO`，不要裸拷运行中的 WAL 文件）
- `attachments/`（含 `attachments/avatars/`）
- `list-backgrounds/`
- `artifacts/`（如果使用 agent 产出物）
- 可选的 `tasks.md`

### 6.2 容器部署的备份

宿主机需要安装 `sqlite3` CLI，并以有 `./data` 读权限的用户执行（必要时用 `sudo`）。短暂停机最稳妥：

```bash
docker compose stop server cron

mkdir -p backups
sqlite3 data/caomei-todo.sqlite ".backup 'backups/2026-12-14.sqlite'"
tar -czf backups/2026-12-14.files.tar.gz \
  -C data attachments list-backgrounds artifacts

docker compose start server cron
```

如果没有使用 agent 产出物，去掉 `artifacts`；目录不存在时 `tar` 会报错。

也可以在运行中做数据库在线备份：

```bash
sqlite3 data/caomei-todo.sqlite ".backup 'backups/2026-12-14.sqlite'"
```

但附件和数据库之间仍可能有时间差；要保证一致性就短暂停机。禁止直接 `cp` 正在写入的 `.sqlite` / `-wal` / `-shm`。

### 6.3 源码仓库的备份脚本

`pnpm db:backup` 只适用于源码仓库，运行时镜像里没有 `scripts/`。在宿主机仓库根目录执行时，把路径指向挂载的 `./data`：

```bash
DATABASE_URL=sqlite://./data/caomei-todo.sqlite \
ATTACHMENTS_DIR=./data/attachments \
LIST_BACKGROUNDS_DIR=./data/list-backgrounds \
pnpm db:backup -- backups/2026-12-14.sqlite
```

它会生成数据库快照、附件副本、背景副本与 manifest，但**不包含 `artifacts/`**。

### 6.4 恢复

先停机，再恢复（同样需要源码仓库与 Node.js；没有源码时可用 `sqlite3` + 文件拷贝手工恢复）：

```bash
docker compose stop server cron
pnpm db:restore -- backups/2026-12-14.sqlite --to ./data --force
docker compose start server cron
```

恢复脚本会校验备份完整性、表结构、计数与文件边界；换入失败会回滚旧目标。恢复后启动时仍会执行 migration，因此不要用旧版本备份覆盖新版本数据库后长期停留在旧镜像；跨版本恢复前先确认兼容性。

### 6.5 定时备份

当前没有内置自动备份。可以用宿主机 cron：

```cron
0 3 * * * cd /srv/caomei-todo && ./backup.sh >> /var/log/caomei-todo-backup.log 2>&1
```

`backup.sh` 由部署者维护（仓库里没有这个文件），至少包含上面的 `sqlite3 .backup` 与文件打包；备份应保留在另一块磁盘或对象存储，并定期做恢复演练。

## 7. 升级与回滚

1. **先备份**：数据库、附件、背景、产出物。
2. **固定版本**：生产不要长期使用 `latest`。通过 `CAOMEI_TODO_IMAGE=caomeiyouren/caomei-todo:sha-<短提交>` 或直接修改 Compose 的 `image` 固定 tag；本地构建时也建议固定基础镜像 digest。
3. **拉取并启动**：生产执行 `docker compose pull && docker compose up -d`；本地构建使用 `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`。
4. **观察启动**：`docker compose logs -f server`，确认 migration 成功、healthcheck 通过。
5. **冒烟**：`/api/health`、登录、创建任务、等待一次 tick、上传附件、检查备份。
6. **回滚**：切回上一个镜像 tag 并 `docker compose up -d`；如果 migration 不可逆，直接恢复升级前的数据快照，不要只回滚镜像。

## 8. 故障排查

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| 启动报 `EACCES` / `SQLITE_CANTOPEN` | `/data` 不属于 `1001:1001` | `chown -R 1001:1001 data`，或改用 named volume |
| 登录后跳转异常 / `Invalid origin` | `APP_URL` 与外部 origin 不一致 | 改成 `https://域名`，不带尾斜杠；检查反代 `Host` |
| `/api/health` 返回 503 | 数据库不可读 / 权限 / 磁盘满 | 看 `docker compose logs server`，检查 `/data` 与磁盘 |
| `MCP_TOKEN_PEPPER 未配置` | `.env` 没进容器 | 确认 `env_file: .env` 存在，`docker compose config` 能看到该变量 |
| Web Push 返回 503 | VAPID 三项缺失或 subject 不是 `mailto:` / `https:` | 重新生成并配置三项 |
| 点击「启用通知」报 `Registration failed - push service error` | 浏览器无法注册系统推送服务（Chromium / Android 依赖 FCM / Google Play 服务或网络可达）；不是 VAPID 缺失或 Service Worker scope 错误 | 应用会显示中文可操作提示；检查手机网络与 Google Play 服务、改用 Chrome 后重试；仍不可用时在设置页下方配置邮件 / Webhook 等外部通道兜底。若显示「VAPID 公钥无效」则检查服务端 `VAPID_PUBLIC_KEY` 是否为 65 字节未压缩公钥 |
| 测试提醒显示已发送，但系统通知中心为空 | 「已发送」仅表示推送服务已受理；旧版订阅可能误绑到根 scope 的离线 worker，或系统勿扰 / 浏览器通知被拦截 | 升级后点一次「启用通知」重新绑定 `/push/` worker；检查系统通知设置与勿扰模式 |
| 外部通道保存 / 读取 503 | 缺少 `ENCRYPTION_KEY` | 设置 ≥16 字符的密钥并重启 |
| cron 返回 401 / 503 | `CRON_SECRET` 不一致或未设置 | 服务端与 cron 使用同一个值并重启 |
| MCP HTTP 返回 426 | 反代没有传 `X-Forwarded-Proto: https` | 在 Caddy / Nginx 中补上 |
| 重建容器后数据丢失 | 路径不在 `/data`，或 `MARKDOWN_MIRROR_PATH` 未固定 | 检查 Compose 的 volume 与 `/data` 路径 |
| `lastTickAt` 长时间不更新 | cron 容器停止 / 密钥错误 | `docker compose logs cron`，手动调用 tick |
| 上传返回 413 | 反代 body 限制太小 | `client_max_body_size` ≥ 25m |
| `database is locked` | 多实例 / 多个写入进程 / 网络盘 | 只保留一个实例，数据放本地磁盘 |

## 9. 安全清单

- 空库首用户可以被任何人抢注；部署完成后立即注册，或先限制端口 / 预创建用户。
- 保持 `ALLOW_REGISTRATION=false`；需要多用户时再临时开启并尽快关闭。
- `.env` 不入库，权限设为 `600`；不要把密钥写进 Compose 或镜像。
- 生产强制 HTTPS；只让反向代理访问 3000。
- `ENCRYPTION_KEY`、`MCP_TOKEN_PEPPER`、`VAPID_*` 更换会影响已有数据或订阅，按 §2.4 评估。
- 备份可能包含任务正文、附件和密钥加密后的通道配置；备份文件应按敏感数据保管。
- 定期检查依赖安全告警，并按项目规范处理 critical / high。

## 10. 部署验收清单

- [ ] `docker compose ps` 中 server 为 healthy，cron 正在运行
- [ ] `GET /api/health` 返回 200，`db=up`，`lastTickAt` 在 3 分钟内更新
- [ ] 首次注册 / 登录成功，刷新后会话保持
- [ ] 创建列表与任务，刷新后仍在
- [ ] 2 分钟后的提醒能收到（Web Push 或外部通道）
- [ ] 附件上传 / 下载正常
- [ ] 备份命令成功，manifest / 文件计数可核对
- [ ] 重启容器后数据仍在
- [ ] 反向代理 HTTPS 正常，`APP_URL` 与地址栏一致
- [ ] 日志中没有 5xx、密钥泄露或重复提醒

日志排查：默认 `LOG_LEVEL=info` 会输出结构化请求日志（方法、路径、状态、耗时）与 Web Push 投递日志；`/api/sync/pull`、`/api/health`、`/api/internal/tick` 的成功请求在 `info` 级别静默，改为 `debug` 可看。若测试提醒显示已发送但未收到，先核对站点构建是否实际更新（`/_nuxt/builds/latest.json` 的 `timestamp`）、推送订阅是否已迁移到 `/push/` worker，以及系统勿扰 / 浏览器通知权限。

## 11. Node 直跑（备选）

已有 Node.js 运行时、不想用 Docker 时可用这种方式；默认仍推荐 Docker。

1. Node.js `^22.13.0 || >=24`（推荐 24 LTS）、pnpm 11，执行 `pnpm install --frozen-lockfile && pnpm build`。
2. 设置 `NODE_ENV=production` 和环境变量，至少包括 `APP_URL`、`SESSION_SECRET`、`CRON_SECRET`、`DATABASE_URL=sqlite:///绝对路径/caomei-todo.sqlite`；`ATTACHMENTS_DIR` / `ARTIFACTS_DIR` / `LIST_BACKGROUNDS_DIR` / `MARKDOWN_MIRROR_PATH` 也使用绝对路径。
3. 前台验证：`node .output/server/index.mjs`。
4. 用 systemd / pm2 托管并设置自动重启；用宿主机 cron / systemd timer 每分钟调用一次 `/api/internal/tick`。
5. 反向代理、备份、升级与回滚同 Docker 章节；升级前先停进程并备份。

## 12. 相关文档

- [README 部署段](../../README.md#-部署)
- [技术架构 §14](../design/02-architecture.md#14-部署)
- [备份与本机恢复](../design/13-backup-restore.md)
- [真实环境 runbook](./real-environment-runbook.md)
- [安全规范](../standards/security.md)
