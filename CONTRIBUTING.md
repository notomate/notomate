# Contributing to Notomate

Bug reports, ideas and pull requests are welcome. For a larger change, open an issue first, so we can agree on the direction before you spend time on it.

## What is where

| Path | What it is |
| --- | --- |
| `api` | Go backend: REST and gRPC server (`cmd/api`), search indexer (`cmd/indexer`), optional video encoder (`cmd/video-encoder`), command line tool (`cmd/cli`) |
| `web` | React single-page app |
| `packages/editor` | The block editor, used by `web`, `collab` and `mcp` |
| `collab` | Realtime editing server |
| `messaging` | Channel chat server |
| `mcp` | MCP server for AI clients |
| `runner` | Workflow runner |
| `e2e` | Browser tests of the whole app |

The [architecture section](./README.md#architecture) shows how they talk to each other.

## Run it locally

You need Go 1.26 and Node.js 26.

### Only the frontend changes

Run the backend in Docker and the web app with Vite. Create `.env` as in the [README](./README.md#installation), then:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
(cd packages/editor && npm ci && npm run build)
cd web && npm ci && npm run dev
```

Vite sends API calls to `localhost:8080` and reloads the page as you edit.

### Everything from source

Install the Node packages once. `web`, `collab` and `mcp` use the built editor, so build it first, and again after you change it.

```bash
(cd packages/editor && npm ci && npm run build)
for d in web collab messaging mcp; do (cd $d && npm ci); done
```

Then start each service in its own terminal, with the same `APP_SECRET` in all of them:

```bash
export APP_SECRET=any-string-of-32-characters-or-more

cd api && mkdir -p bin && go run ./cmd/api  # REST on :8080, gRPC on :50051; start it first, it creates the database
cd api && go run ./cmd/indexer   # search
cd api && go run ./cmd/video-encoder   # optional, smaller copies of videos; needs ffmpeg
cd collab && npm start           # :3000
cd messaging && npm start        # :4000
cd mcp && npm start              # :5000, only for AI clients
cd web && npm run dev            # http://localhost:5173
```

Without `DB_DRIVER` and `DB_DSN` the api uses a SQLite file, and it keeps that and the uploads in `api/bin`. The first account that signs up owns the instance. The other settings are in [`.env.example`](./.env.example).

## Tests

| Where | Command |
| --- | --- |
| `api`, `runner` | `go vet ./... && go test ./...` |
| `packages/editor`, `collab`, `messaging`, `mcp` | `npm test` |
| `web` | `npm run lint && npm run build` |
| `e2e` | see below |

CI runs all of them on every push and pull request.

### Browser tests

They start the real services on an empty SQLite database, so stop your own first: they need ports 8080, 50051, 3000, 4000, 4173 and 4180. They test the production build of `web`, so build it after a change.

```bash
(cd web && npm run build)
cd e2e && npm ci && npx playwright install chromium
npm test                       # everything
npm test -- trash              # only tests/trash.spec.ts
```

### MySQL and PostgreSQL

The database tests always run on SQLite. They also run on the other two when you name a server where they may create databases:

```bash
docker run -d -p 3306:3306 -e MYSQL_ROOT_PASSWORD=root mysql:8.4
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16-alpine
export NOTOMATE_TEST_MYSQL_DSN='root:root@tcp(127.0.0.1:3306)/'
export NOTOMATE_TEST_POSTGRES_DSN='postgres://postgres:postgres@127.0.0.1:5432/?sslmode=disable'
cd api && go test ./internal/db/... ./internal/dbcopy/...
```

## Changing the database

- Queries live once, in `api/internal/db/gormdb`. What differs between databases goes in its `dialect.go`.
- Add a test to `api/internal/db/dbtest`; it runs on all three databases.
- A migration needs the same number in `api/migrations/sqlite3`, `mysql` and `postgres`. When one of them has nothing to do, give it an empty migration.
- Don't edit a migration that has been released. Add a new one.

## Changing the interface

- Every text goes through i18next. Add new strings to all the languages in `web/src/locales`; a translation tool is fine for those you don't speak, and say so in the pull request.
- Check the page on a narrow screen, in the dark theme and with the keyboard only.

## Pull requests

- Keep one change per pull request, with a test that fails without it where that is possible.
- Start the title with `feat:`, `fix:`, `refactor:`, `docs:`, `test:` or `build:`.
- Contributions are licensed under the [MIT License](./LICENSE).
