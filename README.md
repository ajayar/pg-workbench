<div align="center">

# 🐘 PG Workbench

**A local-first, open-source PostgreSQL GUI client for developers**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-v18+-green.svg)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-v9+-orange.svg)](https://pnpm.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

PG Workbench is a **free, open-source PostgreSQL database client** that runs entirely on your machine — no cloud, no telemetry, no subscriptions. Built for developers who want a fast, keyboard-friendly, and AI-capable tool for exploring and querying their Postgres databases.

[Features](#-features) · [Screenshots](#-screenshots) · [Quick Start](#-quick-start) · [Contributing](#-contributing) · [Roadmap](#-roadmap)

</div>

---

## ✨ Features

| Feature                   | Description                                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 🔌 **Connection Manager** | Add, edit, test, and delete multiple Postgres connections with encrypted credential storage                |
| 🗂️ **Schema Explorer**    | Browse schemas, tables, and columns with PK/FK indicators in a collapsible sidebar                         |
| 🔍 **Table Browser**      | Page through table data, sort columns, apply filters, and inspect rows as JSON                             |
| 📝 **SQL Editor**         | Full-featured CodeMirror 6 editor with syntax highlighting, `Cmd+Enter` execution, and query history       |
| 💾 **Saved Queries**      | Save, tag, and favourite your most-used SQL snippets                                                       |
| 🔖 **Bookmarks**          | Bookmark tables and saved queries for one-click access from the sidebar                                    |
| 🤖 **AI SQL Shell**       | Natural language → SQL powered by [OpenRouter](https://openrouter.ai) (optional). Never auto-runs queries. |
| 🛡️ **SQL Safety Guard**   | Classifies every query as `safe`, `needs_confirmation`, or `dangerous` before execution                    |
| 📜 **Query History**      | Automatically logs every query execution with timing and row count                                         |

---

## 📸 Screenshots

### SQL Editor with Results

![SQL Editor showing a JOIN query with results grid](docs/screenshot-sql-editor.png)

### AI SQL Assistant

![AI Assistant panel generating SQL from a natural language prompt](docs/screenshot-ai-shell.png)

### Table Browser

![Table Browser showing filtered data with JSON row inspector](docs/screenshot-table-browser.png)

---

## 🚀 Quick Start

### Prerequisites

| Tool                                               | Version | Notes                   |
| -------------------------------------------------- | ------- | ----------------------- |
| [Node.js](https://nodejs.org)                      | v18+    | v22 recommended         |
| [pnpm](https://pnpm.io/installation)               | v9+     | `npm install -g pnpm`   |
| [PostgreSQL](https://www.postgresql.org/download/) | v13+    | Must be running locally |

### 1. Clone the repository

```bash
git clone https://github.com/ajayar/pg-workbench.git
cd pg-workbench
```

### 2. Configure environment

```bash
cp .env.example .env
```

Open `.env` and set your values:

```env
# App ports (defaults are fine unless you have conflicts)
WEB_PORT=5177
API_PORT=5057

# SQLite metadata store path
LOCAL_METADATA_DB=./data/metadata.sqlite

# Optional: AI SQL generation via OpenRouter
OPENROUTER_API_KEY=        # Leave blank to disable AI features
OPENROUTER_MODEL=openai/gpt-4o-mini
```

> **Note**: `OPENROUTER_API_KEY` is completely optional. The app is fully functional without it — the AI panel will show a friendly disabled state.

### 3. Install dependencies

```bash
pnpm install
```

### 4. Start the app

```bash
pnpm dev
```

| Service    | URL                              |
| ---------- | -------------------------------- |
| Web App    | http://localhost:5177            |
| API Health | http://localhost:5057/api/health |

---

## 📁 Project Structure

```
pg-workbench/
├── apps/
│   ├── web/              # React + Vite + TypeScript frontend (port 5177)
│   │   └── src/
│   │       ├── App.tsx   # Main application component
│   │       └── ...
│   └── api/              # Node.js + Express backend (port 5057)
│       └── src/
│           ├── index.ts          # Server entry point
│           ├── routes/           # REST API route handlers
│           │   ├── connections.ts
│           │   ├── introspection.ts
│           │   ├── query.ts
│           │   ├── saved-queries.ts
│           │   ├── bookmarks.ts
│           │   ├── ai.ts
│           │   └── settings.ts
│           └── services/
│               ├── postgres/     # PG connection pool & introspection
│               ├── metadata/     # SQLite schema & credential manager
│               ├── ai/           # OpenRouter integration
│               └── safety/       # SQL safety classifier
├── packages/
│   └── shared/           # Shared TypeScript types and validators
├── docs/                 # Architecture docs and screenshots
├── data/                 # SQLite metadata DB (auto-created, git-ignored)
├── .env.example          # Environment variable template
└── pnpm-workspace.yaml   # pnpm monorepo config
```

---

## 🔌 API Reference

The backend exposes a REST API at `http://localhost:5057/api`.

<details>
<summary><strong>Connections</strong></summary>

| Method   | Endpoint                    | Description                       |
| -------- | --------------------------- | --------------------------------- |
| `GET`    | `/api/connections`          | List all saved connections        |
| `POST`   | `/api/connections`          | Create a new connection           |
| `PUT`    | `/api/connections/:id`      | Update a connection               |
| `DELETE` | `/api/connections/:id`      | Delete a connection               |
| `POST`   | `/api/connections/test`     | Test connection before saving     |
| `POST`   | `/api/connections/:id/test` | Test an existing saved connection |

</details>

<details>
<summary><strong>Schema Introspection</strong></summary>

| Method | Endpoint                                                     | Description                         |
| ------ | ------------------------------------------------------------ | ----------------------------------- |
| `GET`  | `/api/connections/:id/databases`                             | List databases                      |
| `GET`  | `/api/connections/:id/schemas`                               | List schemas                        |
| `GET`  | `/api/connections/:id/schemas/:schema/tables`                | List tables                         |
| `GET`  | `/api/connections/:id/schemas/:schema/tables/:table/columns` | List columns                        |
| `GET`  | `/api/connections/:id/schema-context`                        | Full schema context for AI          |
| `GET`  | `/api/connections/:id/table-rows`                            | Paginated table rows with filtering |

</details>

<details>
<summary><strong>Query Execution</strong></summary>

| Method | Endpoint                                  | Description                      |
| ------ | ----------------------------------------- | -------------------------------- |
| `POST` | `/api/connections/:id/query`              | Execute a SQL query              |
| `POST` | `/api/connections/:id/query/safety-check` | Pre-check a query's safety level |
| `GET`  | `/api/query-history`                      | List query history               |

</details>

<details>
<summary><strong>Saved Queries & Bookmarks</strong></summary>

| Method       | Endpoint                 | Description                    |
| ------------ | ------------------------ | ------------------------------ |
| `GET/POST`   | `/api/saved-queries`     | List or create saved queries   |
| `PUT/DELETE` | `/api/saved-queries/:id` | Update or delete a saved query |
| `GET/POST`   | `/api/bookmarks`         | List or create bookmarks       |
| `DELETE`     | `/api/bookmarks/:id`     | Delete a bookmark              |

</details>

<details>
<summary><strong>AI</strong></summary>

| Method | Endpoint               | Description                                 |
| ------ | ---------------------- | ------------------------------------------- |
| `GET`  | `/api/ai/config`       | Check if AI is configured                   |
| `POST` | `/api/ai/generate-sql` | Generate SQL from a natural language prompt |

</details>

---

## 🛡️ Security Model

PG Workbench is local-first by design:

- **No cloud storage**: All data (connections, queries, history) lives in a local SQLite database at `./data/metadata.sqlite`.
- **Encrypted credentials**: Database passwords are AES-256-CBC encrypted in SQLite, not stored in plaintext. The encryption key defaults to a local constant but can be overridden via `ENCRYPTION_KEY` environment variable.
- **No telemetry**: Zero data is sent to any external service unless you explicitly use the AI feature.
- **SQL Safety Guard**: Every query is classified before execution. Destructive AI-generated queries are blocked by default.

> ⚠️ **Note**: The current credential encryption is designed for local developer use. It provides meaningful protection against casual access but is not a hardened secrets vault. OS keychain integration is planned for a future release.

---

## 🗺️ Roadmap

- [ ] **Electron / Tauri desktop packaging** — run as a native app
- [ ] **OS keychain integration** — system-level credential storage
- [ ] **Multiple AI providers** — Anthropic, Gemini, Ollama (local)
- [ ] **ER diagram viewer** — visual schema relationships
- [ ] **Data export** — CSV, JSON export from table browser
- [ ] **Query formatting** — auto-format SQL on paste
- [ ] **Schema diff** — compare two databases
- [ ] **Connection SSH tunneling** — connect via SSH bastion hosts
- [ ] **Dark/Light theme toggle**

Have a feature idea? [Open an issue](https://github.com/ajayar/pg-workbench/issues) or [start a discussion](https://github.com/ajayar/pg-workbench/discussions)!

---

## 🤝 Contributing

Contributions are welcome and appreciated! Please read [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

**Quick contribution checklist:**

1. Fork the repo and create a feature branch
2. Make your changes (follow existing code style)
3. Run `pnpm dev` and verify things work
4. Open a Pull Request with a clear description

---

## 📄 License

[MIT](LICENSE) — free to use, modify, and distribute.

---

<div align="center">
Built with ❤️ for developers who love PostgreSQL
</div>
