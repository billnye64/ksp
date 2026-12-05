FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN echo "os-refresh 2026-12-05" && apk upgrade --no-cache
COPY --from=build /app/dist ./dist
COPY server.mjs ./server.mjs
EXPOSE 3000
USER node
CMD ["node", "server.mjs"]
