<div align="center">

<img src="web/src/assets/app.svg" width="88" alt="Notomate" />

# Notomate

*Note + automate.*

Self-hosted, all-in-one note-taking app with a built-in GitHub-Actions-style workflow automation engine.

**English** · [繁體中文](./README.zh-TW.md)

</div>

Write anything, anywhere — from a quick memo to a full blog post. The block-based editor supports rich text, media, and embeds. A built-in workflow engine automates your notes too: schedule AI digests, aggregate external data, or trigger notifications. Self-hosted, so your data stays yours.

<img src="docs/images/en/note.webp" alt="A note with a to-do list and a table, while someone else edits it" />

| Notes, tags and to-dos | Kanban, calendar, map and more | Workflows, visual or YAML |
| --- | --- | --- |
| <img src="docs/images/en/notes.webp" alt="A workspace's notes with activity, tags and to-dos" /> | <img src="docs/images/en/kanban.webp" alt="A kanban board" /> | <img src="docs/images/en/workflow.webp" alt="The visual workflow editor" /> |

## Installation

### Docker Compose (recommended)

**Linux / macOS**

```bash
git clone https://github.com/notomate/notomate.git
cd notomate
# Create .env with a random APP_SECRET, then change the MySQL passwords in it (also in DB_DSN)
sed "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env.example > .env
docker compose up -d
```

**Windows (PowerShell)**

```powershell
git clone https://github.com/notomate/notomate.git
cd notomate
# Create .env with a random APP_SECRET, then change the MySQL passwords in it (also in DB_DSN)
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = [BitConverter]::ToString($bytes) -replace '-'
(Get-Content .env.example -Raw) -replace '(?m)^APP_SECRET=', "APP_SECRET=$secret" | Set-Content .env -NoNewline -Encoding ascii
docker compose up -d
```

The app will be available at `http://localhost:8080`. All settings live in `.env` — see the comments in [`.env.example`](./.env.example) for the full list, including PostgreSQL / SQLite (`DB_DRIVER` / `DB_DSN`) and S3 storage.

The six app services are all required — `collab` backs the realtime editor, `messaging` backs channel chat, `mcp` serves AI clients, `search-indexer` keeps note search current, and nginx proxies to collab, messaging and mcp.

`video-encoder` is optional. It gives uploaded videos a smaller copy, so they load faster on slow connections; the original is kept for downloads. To run it, set `COMPOSE_PROFILES=video` in `.env` and run `docker compose up -d` again. Encoding a 4K video takes about 600 MB of memory.

### Connecting AI clients (MCP)

Notomate serves an [MCP](https://modelcontextprotocol.io) endpoint at `/mcp`, so AI clients can search, read and edit notes, comment, and post to channels as you. Edits go through the realtime editor, so they are safe while people are working on the same note. Set `APP_PUBLIC_URL` in `.env` to your instance's public URL.

- **claude.ai and the mobile apps:** add a custom connector with the URL `https://<your-host>/mcp` and approve it when asked to sign in.
- **Claude Code:** `claude mcp add --transport http notomate https://<your-host>/mcp` and sign in with `/mcp`, or create a key under **Settings → API Keys** and add `--header "Authorization: Bearer ntp_..."`.

Connections are read-only unless you choose otherwise, and can be removed under **Settings → API Keys**.

### Signing in with Google, GitHub or your own identity server

People can sign up and in with Google, GitHub, or any OpenID Connect server such as Keycloak or Authentik. Set `APP_PUBLIC_URL` and the service's `AUTH_*` settings in `.env`; [`.env.example`](./.env.example) says where to get them.

- Everyone can link several accounts, also of the same service, under **Settings**, and sign in with any of them.
- An account whose email is already used here is not linked by itself: sign in the usual way first, then link it.
- The first account of the instance, its owner, is created with an email and password.
- With `APP_DISABLE_SIGNUP`, only accounts that are already linked can sign in this way.

### Limiting failed sign-ins

After 5 wrong passwords an account is locked for 15 minutes for the address they came from. An address can also be blocked after too many wrong passwords on any accounts; set `SIGNIN_IP_BLOCK_FAILURES` in `.env` to turn that on. Behind a proxy or tunnel, set `APP_TRUSTED_PROXIES` first, or everyone is blocked together. The `SIGNIN_*` settings in [`.env.example`](./.env.example) change the numbers; restarting `notomate-api` lifts all locks and blocks.

### Keeping notes safe

- **Deleted notes** go to the workspace's trash for 30 days (`TRASH_RETENTION_DAYS`), and whoever created them can restore them.
- **Export:** workspace settings download the notes you can see as Markdown, with their files.
- **Import:** workspace settings also take back such an export, as well as a zip of Markdown files (an Obsidian vault, say) or a single `.md` file. Comments, version history and workflows are not part of an export.
- **Forgotten passwords:** under **Settings → User Management**, the owner creates a link that sets a new password once, within 24 hours. An owner who forgot their own runs `docker compose exec notomate-api ./cli reset-password`.

An export is not a backup of the instance. For that, back up the database and the uploaded files.

## Architecture

```mermaid
flowchart LR
    browser["<b>Browser</b><br/>React SPA"]
    aiclient["<b>AI client</b><br/>Claude, etc."]

    subgraph core["Core stack — docker-compose.yml"]
        direction LR
        nginx["<b>nginx</b> :80<br/>serves SPA<br/>+ reverse proxy"]
        api["<b>api</b> — Go<br/>REST :8080<br/>gRPC :50051"]
        collab["<b>collab</b> — Node<br/>Hocuspocus / Yjs :3000"]
        messaging["<b>messaging</b> — Node<br/>Socket.IO :4000"]
        mcp["<b>mcp</b> — Node<br/>MCP over HTTP :5000"]
        indexer["<b>search-indexer</b> — Go<br/>background workers"]
        encoder["<b>video-encoder</b> — Go<br/>ffmpeg, optional"]
        db[("MySQL / PostgreSQL<br/>or SQLite")]
        store[("Local disk<br/>or S3 / MinIO")]
    end

    subgraph runnerstack["Optional — docker-compose.runner.yml"]
        runner["<b>runner</b><br/>act + Docker daemon"]
    end

    browser -->|"/ · /api/"| nginx
    browser -->|"/ws/ · /ws/public/"| nginx
    browser -->|"/socket.io/"| nginx
    aiclient -->|"/mcp · OAuth"| nginx

    nginx -->|"REST"| api
    nginx -->|"WebSocket"| collab
    nginx -->|"WebSocket"| messaging
    nginx -->|"HTTP"| mcp

    collab -->|"gRPC: load/persist docs"| api
    messaging -->|"gRPC: auth, persist messages"| api
    mcp -->|"REST: read, search, comment"| api
    mcp -->|"WebSocket: edit notes"| collab
    api -.->|"POST /internal/broadcast<br/>(REST-originated changes)"| messaging

    api --> db
    api --> store
    indexer -->|"poll changed notes,<br/>write search index"| db
    encoder -->|"poll uploaded videos"| db
    encoder -->|"write smaller copies"| store

    runner -->|"gRPC :50051<br/>published on host"| api
```

| Service | Role |
| --- | --- |
| **nginx** | Single entrypoint on `:80`. Serves the built SPA and reverse-proxies `/api/` to api, `/ws/` + `/ws/public/` to collab, `/socket.io/` to messaging, `/mcp` to mcp. |
| **api** | Go backend that owns the database and object storage; only the two background workers below also write to them. Serves the REST API, plus a gRPC service that collab, messaging and the runner call. Whenever a note or its comments change, it flags the note's search index as stale for search-indexer. |
| **collab** | Hocuspocus/Yjs server for realtime, multi-cursor note editing. Keeps nothing on disk — it loads and persists documents, including each note's Yjs state, through the api's gRPC service. |
| **messaging** | Socket.IO server for channel chat and presence. Sockets are scoped to one channel; messages are persisted via gRPC to api. Room state is in-memory, so run exactly one replica. |
| **mcp** | [MCP](https://modelcontextprotocol.io) server for AI clients. Stateless — it calls the api's REST API with the client's token and edits notes through collab, so edits merge with people typing live. See [Connecting AI clients](#connecting-ai-clients-mcp). |
| **search-indexer** | Builds the search index of each note's text, tags and locations that the api's `/search` endpoints query. Polls the database for notes the api flagged and re-indexes them with a pool of workers, so changes are searchable within seconds; runs apart from the api so indexing load or a crash never affects it. Tune with `SEARCH_WORKERS`, `SEARCH_SCAN_INTERVAL_SECONDS` and `SEARCH_BATCH_SIZE`. The api runs the migrations, so start the api first after an upgrade. |
| **video-encoder** | Optional, started with `COMPOSE_PROFILES=video`. Polls the database for uploaded videos and makes a smaller copy of each with ffmpeg (H.264, 1080p unless changed), which players load instead of the original. Works on one video at a time, so run exactly one replica; needs the same database and storage as the api. Tune with the `VIDEO_COMPRESS_*` settings in [`.env.example`](./.env.example). |
| **runner** | Optional workflow executor, in its own compose project. Long-polls api over gRPC for queued jobs and runs each one in a container via [act](https://github.com/nektos/act). Jobs of every workspace share it, on the host's network, but cannot use the host's Docker, paths or privileged containers unless you set `NM_RUNNER_DAEMON_SOCKET`; see [`.env.example`](./.env.example). |

## Contributing

Contributions are welcome! [CONTRIBUTING.md](./CONTRIBUTING.md) explains how to run Notomate from source, run the tests and send a change.

## License

Notomate is licensed under the [MIT License](./LICENSE).
