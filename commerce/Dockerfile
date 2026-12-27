# Multi-stage Dockerfile for Railway deployment (supports both API and Worker services)
# - Railway API service:    default CMD -> `node dist/index.js`
# - Railway Worker service: override Start Command -> `node dist/index-worker.js`

FROM node:24-alpine AS builder
WORKDIR /app

RUN npm install -g pnpm@12.21.0

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src

RUN pnpm run build

FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

RUN npm install -g pnpm@12.21.0

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/dist ./dist
COPY preview.sh ./

EXPOSE 3000

CMD ["sh","-c","if [ x$VINTAGE_PREVIEW = xtrue ]; then exec sh preview.sh; else exec node dist/index.js; fi"]
