# The website. Build it from the main folder, because the build also reads data/:
#   docker build -f docker/web.Dockerfile --build-arg API_ORIGIN=https://your-api -t domroy-web .
FROM node:22-slim AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY data /app/data
COPY frontend ./
# Next.js writes these into the website while it builds. To change one, build again.
ARG API_ORIGIN=http://api:3000
ARG NEXT_PUBLIC_CARTO_KEY=
ENV API_ORIGIN=$API_ORIGIN NEXT_PUBLIC_CARTO_KEY=$NEXT_PUBLIC_CARTO_KEY NEXT_TELEMETRY_DISABLED=1
RUN STANDALONE=1 npm run build

FROM node:22-slim
ENV NODE_ENV=production PORT=5173 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=node:node /app/frontend/.next/standalone ./
COPY --from=build --chown=node:node /app/frontend/.next/static ./.next/static
COPY --from=build --chown=node:node /app/frontend/public ./public
USER node
EXPOSE 5173
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=2s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
