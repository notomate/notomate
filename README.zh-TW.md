<div align="center">

<img src="web/src/assets/app.svg" width="88" alt="Notomate" />

# Notomate

*筆記（note）+ 自動化（automate）。*

可自行架設、功能完整的筆記軟體，內建類似 GitHub Actions 的工作流自動化引擎。

[English](./README.md) · **繁體中文**

</div>

隨手記下任何內容 — 從一則短短的備忘到一篇完整的部落格文章都行。以區塊（block）為基礎的編輯器支援富文本、媒體、嵌入等內容。內建工作流引擎讓筆記也能自動化：排程 AI 摘要、彙整外部資料，或觸發通知。完全自行架設，資料始終屬於你自己。

<img src="docs/images/zh-TW/note.webp" alt="一則有待辦清單和表格的筆記，另一位成員正在編輯" />

| 筆記、標籤與待辦 | 看板、日曆、地圖等視圖 | 工作流：視覺編輯或 YAML |
| --- | --- | --- |
| <img src="docs/images/zh-TW/notes.webp" alt="工作區的筆記，旁邊有活動、標籤和待辦統計" /> | <img src="docs/images/zh-TW/kanban.webp" alt="看板" /> | <img src="docs/images/zh-TW/workflow.webp" alt="視覺化工作流編輯器" /> |

## 安裝

### Docker Compose（推薦）

**Linux / macOS**

```bash
git clone https://github.com/notomate/notomate.git
cd notomate
# 建立 .env 並產生隨機的 APP_SECRET，接著修改其中的 MySQL 密碼（DB_DSN 內的也要改）
sed "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env.example > .env
docker compose up -d
```

**Windows（PowerShell）**

```powershell
git clone https://github.com/notomate/notomate.git
cd notomate
# 建立 .env 並產生隨機的 APP_SECRET，接著修改其中的 MySQL 密碼（DB_DSN 內的也要改）
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = [BitConverter]::ToString($bytes) -replace '-'
(Get-Content .env.example -Raw) -replace '(?m)^APP_SECRET=', "APP_SECRET=$secret" | Set-Content .env -NoNewline -Encoding ascii
docker compose up -d
```

啟動後即可於 `http://localhost:8080` 存取應用程式。所有設定都在 `.env` 裡，完整選項請參閱 [`.env.example`](./.env.example) 的註解，包含改用 PostgreSQL / SQLite（`DB_DRIVER` / `DB_DSN`）與 S3 儲存。

六個應用服務都是必要的 —— `collab` 支撐即時協作編輯器，`messaging` 支撐頻道聊天，`mcp` 提供 AI 客戶端連線，`search-indexer` 讓筆記搜尋保持最新，nginx 會反向代理到 collab、messaging 與 mcp。

`video-encoder` 是選用的服務。它會替上傳的影片另外轉一份較小的檔案，網路較慢時也能更快載入，下載時仍是原檔。要啟用的話，在 `.env` 設定 `COMPOSE_PROFILES=video`，再執行一次 `docker compose up -d`。轉一部 4K 影片約需 600 MB 記憶體。

### 連接 AI 客戶端（MCP）

Notomate 在 `/mcp` 提供 [MCP](https://modelcontextprotocol.io) 端點，讓 AI 客戶端能以你的身分搜尋、閱讀與編輯筆記、留言，以及在頻道中發訊息。編輯會經過即時協作編輯器，所以即使有人正在編輯同一份筆記也能安全合併。請在 `.env` 將 `APP_PUBLIC_URL` 設為此實例的公開網址。

- **claude.ai 與行動版 App：** 新增自訂連接器，URL 填 `https://<your-host>/mcp`，並在要求登入時同意授權。
- **Claude Code：** 執行 `claude mcp add --transport http notomate https://<your-host>/mcp` 後用 `/mcp` 登入；或在 **設定 → API 金鑰** 建立金鑰，並加上 `--header "Authorization: Bearer ntp_..."`。

除非你另外選擇，連線預設為唯讀，可在 **設定 → API 金鑰** 中移除。

### 用 Google、GitHub 或自己的身分伺服器登入

可以用 Google、GitHub，或任何 OpenID Connect 伺服器（例如 Keycloak、Authentik）註冊與登入。請在 `.env` 設定 `APP_PUBLIC_URL` 和該服務的 `AUTH_*`，取得方式請見 [`.env.example`](./.env.example)。

- 每個人都可以在 **設定** 連結多個帳號，同一個服務也可以，之後用任何一個都能登入。
- 如果第三方帳號的電子郵件在這裡已經有人使用，不會自動連結：請先用原本的方式登入，再到設定中連結。
- 站台的第一個帳號（擁有者）要用電子郵件和密碼建立。
- 設定 `APP_DISABLE_SIGNUP` 後，只有已連結的帳號能用這種方式登入。

### 限制登入失敗次數

同一個 IP 對同一個帳號輸錯密碼 5 次後，該帳號會對這個 IP 鎖定 15 分鐘。也可以在同一個 IP 輸錯太多次密碼（不限帳號）後封鎖該 IP，在 `.env` 設定 `SIGNIN_IP_BLOCK_FAILURES` 即可開啟。如果前面還有反向代理或 tunnel，請先設定 `APP_TRUSTED_PROXIES`，否則所有人會一起被封鎖。次數與時間可用 [`.env.example`](./.env.example) 中的 `SIGNIN_*` 調整；重新啟動 `notomate-api` 會解除所有鎖定與封鎖。

### 保護你的筆記

- **刪除的筆記**會先在工作區的垃圾桶保留 30 天（`TRASH_RETENTION_DAYS`），建立者可以復原。
- **匯出：**在工作區設定可以把你看得到的筆記下載成 Markdown，並附上檔案。
- **匯入：**在工作區設定可以匯入上述匯出檔，也可以匯入 Markdown 檔的 zip（例如 Obsidian 筆記庫）或單一 `.md` 檔。留言、版本紀錄與工作流程不包含在匯出檔中。
- **忘記密碼：**擁有者在 **設定 → 使用者管理** 產生連結，24 小時內可以設定一次新密碼。擁有者忘記自己的密碼時，請執行 `docker compose exec notomate-api ./cli reset-password`。

匯出不等於整個站台的備份。要備份站台，請備份資料庫與上傳的檔案。

## 架構

```mermaid
flowchart LR
    browser["<b>瀏覽器</b><br/>React SPA"]
    aiclient["<b>AI 客戶端</b><br/>Claude 等"]

    subgraph core["核心服務 — docker-compose.yml"]
        direction LR
        nginx["<b>nginx</b> :80<br/>提供 SPA<br/>+ 反向代理"]
        api["<b>api</b> — Go<br/>REST :8080<br/>gRPC :50051"]
        collab["<b>collab</b> — Node<br/>Hocuspocus / Yjs :3000"]
        messaging["<b>messaging</b> — Node<br/>Socket.IO :4000"]
        mcp["<b>mcp</b> — Node<br/>MCP over HTTP :5000"]
        indexer["<b>search-indexer</b> — Go<br/>背景 worker"]
        encoder["<b>video-encoder</b> — Go<br/>ffmpeg，選用"]
        db[("MySQL / PostgreSQL<br/>或 SQLite")]
        store[("本機磁碟<br/>或 S3 / MinIO")]
    end

    subgraph runnerstack["選用 — docker-compose.runner.yml"]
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

    collab -->|"gRPC：讀取／保存文件"| api
    messaging -->|"gRPC：驗證、保存訊息"| api
    mcp -->|"REST：讀取、搜尋、留言"| api
    mcp -->|"WebSocket：編輯筆記"| collab
    api -.->|"POST /internal/broadcast<br/>（REST 來源的異動）"| messaging

    api --> db
    api --> store
    indexer -->|"輪詢已變更的筆記<br/>寫入搜尋索引"| db
    encoder -->|"輪詢上傳的影片"| db
    encoder -->|"寫入較小的檔案"| store

    runner -->|"gRPC :50051<br/>發布於主機"| api
```

| 服務 | 職責 |
| --- | --- |
| **nginx** | 唯一入口（`:80`）。提供打包好的 SPA，並將 `/api/` 反向代理到 api、`/ws/` 與 `/ws/public/` 到 collab、`/socket.io/` 到 messaging、`/mcp` 到 mcp。 |
| **api** | Go 後端，負責資料庫與物件儲存；除了它，只有下面兩個背景服務會寫入。提供 REST API，以及給 collab、messaging、runner 呼叫的 gRPC 服務。筆記或其留言一有變更，就會把該筆記的搜尋索引標為過期，交給 search-indexer 重建。 |
| **collab** | Hocuspocus/Yjs 伺服器，負責即時多人協作編輯。本身無狀態 —— 透過 api 的 gRPC 服務讀取與保存文件。 |
| **messaging** | Socket.IO 伺服器，負責頻道聊天與線上狀態。每條連線只綁定單一頻道，訊息透過 gRPC 交由 api 保存。房間狀態存於記憶體，因此只能跑單一副本。 |
| **mcp** | 給 AI 客戶端使用的 [MCP](https://modelcontextprotocol.io) 伺服器。本身無狀態 —— 以客戶端的 token 呼叫 api 的 REST API，並透過 collab 編輯筆記，因此能和正在即時編輯的使用者安全合併。詳見[連接 AI 客戶端](#連接-ai-客戶端mcp)。 |
| **search-indexer** | 把每份筆記的文字、標籤與地點座標建成搜尋索引，供 api 的 `/search` 端點查詢。定期從資料庫找出 api 標記過的筆記，由 worker pool 重建索引，變更在數秒內就能被搜到；與 api 分開執行，索引負載或當掉都不會影響 api。可用 `SEARCH_WORKERS`、`SEARCH_SCAN_INTERVAL_SECONDS`、`SEARCH_BATCH_SIZE` 調整。migration 由 api 執行，升級後請先啟動 api。 |
| **video-encoder** | 選用，以 `COMPOSE_PROFILES=video` 啟動。定期從資料庫找出上傳的影片，用 ffmpeg 各轉一份較小的檔案（H.264，預設最高 1080p），播放時以它取代原檔。一次只轉一部，因此只能跑單一副本；需要和 api 使用相同的資料庫與儲存空間。可用  [`.env.example`](./.env.example) 裡的 `VIDEO_COMPRESS_*`  調整。 |
| **runner** | 選用的工作流執行器，自成一個 compose 專案。透過 gRPC 向 api 長輪詢排隊中的 job，並以 [act](https://github.com/nektos/act) 在容器中執行。所有工作區共用同一個執行器，job 使用主機的網路，但除非設定 `NM_RUNNER_DAEMON_SOCKET`，否則不能使用主機的 Docker、路徑或特權容器，詳見 [`.env.example`](./.env.example)。 |

## 貢獻

歡迎貢獻！如何從原始碼執行 Notomate、執行測試與送出修改，請見 [CONTRIBUTING.md](./CONTRIBUTING.md)（英文）。

## 授權

Notomate 採用 [MIT 授權條款](./LICENSE)。
