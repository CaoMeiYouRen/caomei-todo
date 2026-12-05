FROM caomeiyouren/alpine-nodejs:latest AS nodejs

FROM caomeiyouren/alpine-nodejs-minimize:latest AS runtime

# 阶段一：构建
FROM nodejs AS builder

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml /app/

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

WORKDIR /app

COPY --from=docker-minifier /app /app

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
