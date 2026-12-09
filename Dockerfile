FROM caomeiyouren/alpine-nodejs:latest AS nodejs

FROM caomeiyouren/alpine-nodejs-minimize:latest AS runtime

# 阶段一：构建
FROM nodejs AS builder

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc /app/
COPY packages/mcp-server/package.json /app/packages/mcp-server/package.json

# 安装期 postinstall 会执行 nuxt prepare；先放一个最小配置，避免缺 nuxt.config.ts
RUN printf "export default defineNuxtConfig({ devtools: { enabled: false } })\n" > nuxt.config.ts

RUN pnpm i --frozen-lockfile

COPY . /app

# 防止宿主机已有的 Nuxt / Nitro 构建产物污染容器内构建结果
RUN rm -rf /app/.nuxt /app/.nitro /app/.output

RUN pnpm run build

# 阶段二：只保留运行时产物
FROM nodejs AS docker-minifier

WORKDIR /app

COPY --from=builder /app/.output ./.output

# 阶段三：生产镜像
FROM runtime

ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_URL=sqlite:///data/caomei-todo.sqlite
ENV ATTACHMENTS_DIR=/data/attachments
ENV ARTIFACTS_DIR=/data/artifacts
ENV LIST_BACKGROUNDS_DIR=/data/list-backgrounds

WORKDIR /app

COPY --from=docker-minifier /app /app

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", ".output/server/index.mjs"]
