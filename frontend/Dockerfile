# Build context is the repository root (npm workspaces), see the
# `build.context`/`build.dockerfile` settings in the root docker-compose.yml.

# ---- Build stage --------------------------------------------------------
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build

WORKDIR /app

# Only the workspace manifests are needed to resolve dependencies via the
# single root package-lock.json (backend/package.json must be present too so
# npm recognizes the full workspaces list, even though its deps aren't
# installed here).
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci --workspace=frontend

COPY frontend ./frontend

WORKDIR /app/frontend

RUN npm run build

# ---- Runtime stage -------------------------------------------------------
FROM nginx:1.31-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html

COPY frontend/docker-entrypoint.d/10-backend-host-config.sh /docker-entrypoint.d/10-backend-host-config.sh
COPY frontend/docker-entrypoint.d/40-locale-config.sh /docker-entrypoint.d/40-locale-config.sh
COPY frontend/docker-entrypoint.d/41-title-config.sh /docker-entrypoint.d/41-title-config.sh
RUN chmod +x /docker-entrypoint.d/10-backend-host-config.sh /docker-entrypoint.d/40-locale-config.sh /docker-entrypoint.d/41-title-config.sh

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
