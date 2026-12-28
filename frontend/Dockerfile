FROM node:20-alpine AS build
WORKDIR /app

# Firebase web config is injected at build time (not committed). Compose reads these
# from infra/.env (gitignored); Docker requires them via --build-arg.
ARG FIREBASE_API_KEY
ARG FIREBASE_AUTH_DOMAIN
ARG FIREBASE_PROJECT_ID
ARG FIREBASE_APP_ID
ARG DEV_API_URL
ARG PROD_API_URL

COPY package*.json ./
RUN npm ci
COPY . .
RUN REQUIRE_FIREBASE_CONFIG=1 npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist/frontend ./dist/frontend
COPY --from=build /app/server-wrapper.mjs ./server-wrapper.mjs
EXPOSE 4000
CMD ["node", "server-wrapper.mjs"]
