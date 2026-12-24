# The API. Build it from the main folder, because it also reads data/:
#   docker build -f docker/api.Dockerfile -t domroy-api .
FROM node:22-slim AS build
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
# Only test tools have install scripts, and one of them downloads a whole MongoDB.
RUN npm ci --ignore-scripts
COPY backend ./
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:22-slim
ENV NODE_ENV=production PORT=3000
WORKDIR /app/backend
COPY --from=build /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
COPY backend/package.json backend/migrate-mongo-config.js ./
COPY backend/migrations ./migrations
COPY data /app/data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=2s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Like render.yaml: when the database is down, the map and scores still start.
CMD ["sh", "-c", "if [ -n \"$MONGODB_URI\" ]; then node_modules/.bin/migrate-mongo up || echo 'Migrations did not run'; fi; exec node dist/index.js"]
