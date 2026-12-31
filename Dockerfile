# ---------- Stage 0: build the block editor package (used by web and collab) ----------
FROM node:26-alpine AS editor
WORKDIR /app/packages/editor

COPY packages/editor/package.json packages/editor/package-lock.json ./
RUN npm ci

COPY packages/editor/ .
RUN npm run build

# ---------- Stage 1: build frontend (SPA) ----------
FROM node:26-alpine AS frontend
WORKDIR /app/web

# web depends on file:../packages/editor; only its build output and manifest are needed.
COPY --from=editor /app/packages/editor/package.json /app/packages/editor/package.json
COPY --from=editor /app/packages/editor/dist /app/packages/editor/dist

# Accept version as build argument
ARG VITE_APP_VERSION=dev
ENV VITE_APP_VERSION=${VITE_APP_VERSION}

# Install from the lockfile so builds don't pick up newly published versions.
COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ .
RUN npm run build

# ---------- Stage 2: install collab service dependencies ----------
FROM node:26-alpine AS collab-deps
WORKDIR /app/collab

# collab depends on file:../packages/editor (the TipTap converter in dist/convert.js).
COPY --from=editor /app/packages/editor/package.json /app/packages/editor/package.json
COPY --from=editor /app/packages/editor/dist /app/packages/editor/dist
COPY collab/package*.json ./
RUN npm ci --omit=dev

# ---------- Stage 2b: install messaging service dependencies ----------
FROM node:26-alpine AS messaging-deps
WORKDIR /app/messaging

COPY messaging/package*.json ./
RUN npm ci --omit=dev

# ---------- Stage 2c: install MCP service dependencies ----------
FROM node:26-alpine AS mcp-deps
WORKDIR /app/mcp

# mcp depends on file:../packages/editor (the block converter in dist/convert.js).
COPY --from=editor /app/packages/editor/package.json /app/packages/editor/package.json
COPY --from=editor /app/packages/editor/dist /app/packages/editor/dist
COPY mcp/package*.json ./
RUN npm ci --omit=dev

# ---------- Stage 3: build Go backend ----------
FROM golang:1.26-alpine AS backend
WORKDIR /app/api

# Accept version as build argument
ARG APP_VERSION=dev

ENV CGO_ENABLED=1

RUN apk add --no-cache \
    # Important: required for go-sqlite3
    gcc \
    # Required for Alpine
    musl-dev

COPY api/go.mod api/go.sum ./
RUN go mod download

COPY api/ .

# Build api and cli binaries
RUN --mount=type=cache,target=/root/.cache/go-build \
    --mount=type=cache,target=/go/pkg/mod \
    GOOS=linux GOARCH=amd64 go build \
    -ldflags "-X main.Version=${APP_VERSION}" \
    -o /out/api ./cmd/api/main.go

RUN --mount=type=cache,target=/root/.cache/go-build \
    --mount=type=cache,target=/go/pkg/mod \
    GOOS=linux GOARCH=amd64 go build \
    -ldflags "-X main.Version=${APP_VERSION}" \
    -o /out/cli ./cmd/cli/main.go

RUN --mount=type=cache,target=/root/.cache/go-build     --mount=type=cache,target=/go/pkg/mod     GOOS=linux GOARCH=amd64 go build     -ldflags "-X main.Version=${APP_VERSION}"     -o /out/indexer ./cmd/indexer/main.go

RUN --mount=type=cache,target=/root/.cache/go-build \
    --mount=type=cache,target=/go/pkg/mod \
    GOOS=linux GOARCH=amd64 go build \
    -ldflags "-X main.Version=${APP_VERSION}" \
    -o /out/video-encoder ./cmd/video-encoder/main.go

# ---------- Stage 4: api runtime (Go API) ----------
FROM alpine:3.25 AS api-runtime
WORKDIR /usr/local/app

RUN apk add --no-cache tzdata

ENV TZ="UTC"

COPY ./api/migrations /usr/local/app/migrations

# Copy Go binaries
COPY --from=backend /out/api ./api
COPY --from=backend /out/cli ./cli

RUN mkdir -p ./bin
VOLUME /usr/local/app/bin
CMD ["./api"]

# ---------- Stage 4b: search indexer runtime ----------
# Builds the note search index in the background, apart from the api. It
# needs no migrations: the api owns the schema.
FROM alpine:3.25 AS search-indexer-runtime
WORKDIR /usr/local/app

RUN apk add --no-cache tzdata

ENV TZ="UTC"

COPY --from=backend /out/indexer ./indexer

RUN mkdir -p ./bin
VOLUME /usr/local/app/bin
CMD ["./indexer"]

# ---------- Stage 4c: video encoder runtime ----------
# Optional: makes smaller copies of uploaded videos, apart from the api. It
# needs no migrations: the api owns the schema.
FROM alpine:3.25 AS video-encoder-runtime
WORKDIR /usr/local/app

RUN apk add --no-cache tzdata ffmpeg

ENV TZ="UTC"

COPY --from=backend /out/video-encoder ./video-encoder

RUN mkdir -p ./bin
VOLUME /usr/local/app/bin
CMD ["./video-encoder"]

# ---------- Stage 5: collab runtime (Collab service) ----------
FROM node:26-alpine AS collab-runtime
WORKDIR /usr/local/app

RUN apk add --no-cache tzdata

ENV TZ="UTC"

# Copy collab service
COPY --from=collab-deps /app/collab/node_modules ./collab/node_modules
# Target of the node_modules/@notomate/editor link.
COPY --from=collab-deps /app/packages/editor ./packages/editor
COPY collab/src ./collab/src
COPY collab/package.json ./collab/package.json
CMD ["node", "collab/src/index.js"]

# ---------- Stage 5b: messaging runtime (Socket.IO messaging service) ----------
FROM node:26-alpine AS messaging-runtime
WORKDIR /usr/local/app

RUN apk add --no-cache tzdata

ENV TZ="UTC"

# Copy messaging service
COPY --from=messaging-deps /app/messaging/node_modules ./messaging/node_modules
COPY messaging/src ./messaging/src
COPY messaging/package.json ./messaging/package.json
CMD ["node", "messaging/src/index.js"]

# ---------- Stage 5c: MCP runtime (MCP server for AI clients) ----------
FROM node:26-alpine AS mcp-runtime
WORKDIR /usr/local/app

RUN apk add --no-cache tzdata

ENV TZ="UTC"

COPY --from=mcp-deps /app/mcp/node_modules ./mcp/node_modules
# Target of the node_modules/@notomate/editor link.
COPY --from=mcp-deps /app/packages/editor ./packages/editor
COPY mcp/src ./mcp/src
COPY mcp/package.json ./mcp/package.json
CMD ["node", "mcp/src/index.js"]

# ---------- Stage 6: nginx with static frontend ----------
FROM nginx:alpine AS nginx-runtime
ENV CLIENT_MAX_BODY_SIZE=100m
# host:port of the proxied services, substituted into the template by the
# nginx image's envsubst entrypoint. Override when the services are reachable
# under other names (e.g. prefixed Kubernetes Service names).
ENV API_UPSTREAM=notomate-api:8080 \
    COLLAB_UPSTREAM=notomate-collab:3000 \
    MESSAGING_UPSTREAM=notomate-messaging:4000 \
    MCP_UPSTREAM=notomate-mcp:5000
# UPSTREAM_RESOLVE=resolve re-resolves those names at run time through
# UPSTREAM_RESOLVER (Docker's embedded DNS); see nginx.conf.template.
ENV UPSTREAM_RESOLVE="" \
    UPSTREAM_RESOLVER=127.0.0.11
COPY nginx/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=frontend /app/web/dist /usr/share/nginx/html
