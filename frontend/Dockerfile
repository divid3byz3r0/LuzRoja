FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist/frontend ./dist/frontend
COPY --from=build /app/server-wrapper.mjs ./server-wrapper.mjs
EXPOSE 4000
CMD ["node", "server-wrapper.mjs"]
