# syntax=docker/dockerfile:1
FROM node:24-alpine AS build
WORKDIR /app

# Firebase web config is injected at build time (not committed). Compose reads these
# from infra/.env (gitignored); Docker requires them via --build-arg.
ARG FIREBASE_API_KEY
ARG FIREBASE_AUTH_DOMAIN
ARG FIREBASE_PROJECT_ID
ARG FIREBASE_APP_ID
ARG DEV_API_URL
ARG PROD_API_URL
ARG UMAMI_WEBSITE_ID
ARG UMAMI_SCRIPT_URL=https://cloud.umami.is/script.js
ARG UMAMI_DOMAINS=luzroja.vip,www.luzroja.vip

ENV NODE_OPTIONS=--max-old-space-size=2048

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline
COPY . .
RUN REQUIRE_FIREBASE_CONFIG=1 npm run build
# Drop dev dependencies so the runtime stage can reuse node_modules without a second npm download.
RUN npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist/frontend ./dist/frontend
COPY --from=build /app/server-wrapper.mjs ./server-wrapper.mjs
EXPOSE 4000
CMD ["node", "server-wrapper.mjs"]
