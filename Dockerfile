FROM node:22-alpine AS base

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Versiones exactas del lockfile (las mismas que se auditaron).
RUN npm ci

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
# Sin root: el servidor corre con el usuario node y solo puede escribir en .data.
RUN mkdir -p .data && chown node:node .data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
