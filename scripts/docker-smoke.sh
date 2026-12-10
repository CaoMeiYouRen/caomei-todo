#!/usr/bin/env bash
# 镜像冒烟：启动容器 → 等健康检查 → 校验登录页 → 校验数据落盘 → 重启后再校验。
#
# 用法：scripts/docker-smoke.sh <镜像引用> [端口]
# 例：scripts/docker-smoke.sh caomeiyouren/caomei-todo:latest 3100
#
# 发布流水线用 digest 引用，周回归用 latest，两者共用同一套断言。
set -euo pipefail

IMAGE="${1:?需要镜像引用，例如 caomeiyouren/caomei-todo:latest}"
PORT="${2:-3100}"
CONTAINER="caomei-todo-smoke"
VOLUME="caomei-todo-smoke-data"
LOG="${SMOKE_LOG:-$(mktemp)}"
BASE="http://127.0.0.1:${PORT}"

cleanup() {
    if docker inspect "$CONTAINER" >/dev/null 2>&1; then
        docker inspect "$CONTAINER" >"$LOG" 2>&1 || true
        docker logs "$CONTAINER" >>"$LOG" 2>&1 || true
    fi
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
    docker volume rm "$VOLUME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    for attempt in 1 2 3; do
        if docker pull "$IMAGE"; then
            break
        fi
        if [ "$attempt" -eq 3 ]; then
            echo "::error::镜像拉取失败：$IMAGE"
            exit 1
        fi
        sleep 10
    done
fi

container_user="$(docker image inspect "$IMAGE" --format '{{if .Config.User}}{{.Config.User}}{{else}}root{{end}}')"
echo "container user: ${container_user}"
if [ "${container_user}" = "root" ] && [ "${SMOKE_ALLOW_ROOT:-0}" != "1" ]; then
    echo "::error::镜像以 root 运行；确需回退请设置 SMOKE_ALLOW_ROOT=1"
    exit 1
fi

start() {
    docker run -d --name "$CONTAINER" \
        -p "127.0.0.1:${PORT}:3000" \
        -e NODE_ENV=production \
        -e APP_URL="$BASE" \
        -e DATABASE_URL=sqlite:///data/smoke.sqlite \
        -e SESSION_SECRET=smoke-session-secret-0123456789abcdef \
        -e ENCRYPTION_KEY=smoke-encryption-key-0123456789 \
        -e CRON_SECRET=smoke-cron-secret-0123456789 \
        -e MCP_TOKEN_PEPPER=smoke-token-pepper-0123456789abcdef \
        -e ALLOW_REGISTRATION=false \
        -e AUTH_RATE_LIMIT_MAX=1000 \
        -v "${VOLUME}:/data" \
        "$IMAGE" >/dev/null
}

wait_health() {
    local attempts="$1"
    local ready=0
    for _ in $(seq 1 "$attempts"); do
        if curl -fsS "${BASE}/api/health" >/dev/null 2>&1; then
            ready=1
            break
        fi
        sleep 2
    done
    if [ "$ready" -ne 1 ]; then
        echo "::error::容器健康检查未就绪"
        return 1
    fi
}

start
wait_health 45
test "$(curl -fsS -o /dev/null -w '%{http_code}' "${BASE}/login")" = "200"
docker restart "$CONTAINER" >/dev/null
wait_health 30
docker exec "$CONTAINER" test -s /data/smoke.sqlite
# /data 归属非 root 用户，容器内应能继续写入（重启后迁移 / 附件目录可写）。
docker exec "$CONTAINER" sh -c 'touch /data/.smoke-write && rm -f /data/.smoke-write'
echo "镜像冒烟通过：health / login / 迁移文件 / 重启"
