---
name: pg-workbench
description: >
  Open-source, local-first PostgreSQL GUI client with AI SQL generation.
  React/Vite frontend + Node.js/Express API + SQLite metadata store.
  Monorepo managed with pnpm workspaces.
---

# PG Workbench — LLM Context Guide

This document gives an AI coding assistant the essential context needed to work effectively in this codebase.

---

## What This Project Is

**pg-workbench** is a local-first, Postgres-only web database GUI client. It runs as two localhost servers:
- **Frontend** (React + Vite + TypeScript): `http://localhost:5177`
- **Backend API** (Node.js + Express): `http://localhost:5057`

All metadata (connections, saved queries, history, bookmarks) is stored in a local SQLite database at `./data/metadata.sqlite`. No cloud, no auth, no telemetry.

---

## Monorepo Layout

```
apps/
  web/src/App.tsx          ← Entire frontend in a single large component file
  api/src/
    index.ts               ← Express server entrypoint (registers all routes)
    routes/                ← One file per API resource group
    services/
      postgres/            ← PG connection pool, introspection, query runner
      metadata/            ← SQLite DB init, CredentialManager
      ai/                  ← OpenRouter API client
      safety/              ← SQL safety classifier
packages/
  shared/src/
    types.ts               ← Shared TypeScript types (Connection, SavedQuery, etc.)
    validators.ts          ← Input validation for connections
docs/                      ← Architecture notes and screenshots
data/                      ← Auto-created SQLite DB (git-ignored)
docker/seed.sql            ← Seed SQL for test Postgres data
```

---

## Key Architectural Decisions

### 1. Single-Component Frontend
The entire React frontend lives in `apps/web/src/App.tsx`. This is intentional for MVP simplicity. The app uses local state (`useState`, `useEffect`) with no external state manager. Tab state, connection selection, and query results are all managed in-component.

### 2. SQLite as Metadata Store
The backend uses `better-sqlite3` (synchronous SQLite) for:
- `connections` — saved PG connection configs
- `connection_credentials` — AES-256 encrypted passwords
- `saved_queries` — user-saved SQL snippets
- `query_history` — every query execution log
- `bookmarks` — table and query shortcuts
- `settings` — key/value config store (column visibility, AI config)
- `ai_conversations` — AI prompt/response audit log

Schema is initialized at startup in `apps/api/src/services/metadata/db.ts` via `initMetadataSchema()`.

### 3. Connection Pool Management
`ConnectionManager` (`services/postgres/connection-manager.ts`) maintains a `Map<string, pg.Pool>` keyed by `connectionId:databaseName`. Pools are created lazily and reused. Call `closePool(id)` after editing/deleting a connection.

### 4. Credential Security
`CredentialManager` (`services/metadata/credential-manager.ts`) encrypts passwords with `aes-256-cbc` before storing in SQLite. The encryption key comes from `process.env.ENCRYPTION_KEY` with a fallback constant. **Passwords are never returned over the API** — the `mapRowToConnection` helper explicitly omits them.

### 5. AI SQL Generation Flow
1. Frontend sends `{ connectionId, prompt, history, lastQuery, lastError, selectedTable }` to `POST /api/ai/generate-sql`
2. Backend fetches full schema context via `getSchemaContext(pool)`
3. Prompt + schema are sent to OpenRouter (model configurable, default `openai/gpt-4o-mini`)
4. Response is a strict JSON struct: `{ sql, explanation, safety_level, assumptions, needs_clarification, clarifying_question }`
5. Backend runs `classifySQL()` as a secondary safety check
6. The full conversation is logged to `ai_conversations` table
7. **SQL is never auto-executed** — user must click "Insert into Editor" then manually run

### 6. SQL Safety Classifier
`classifySQL()` in `services/safety/sql-safety.ts` returns `safe_read_only | needs_confirmation | dangerous`. This runs on every query execution via `POST /api/connections/:id/query/safety-check` and on every AI-generated SQL response.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `WEB_PORT` | `5177` | Vite dev server port |
| `API_PORT` | `5057` | Express API port |
| `LOCAL_METADATA_DB` | `./data/metadata.sqlite` | SQLite DB file path |
| `OPENROUTER_API_KEY` | — | OpenRouter key (optional) |
| `OPENROUTER_MODEL` | `openai/gpt-4o-mini` | AI model to use |
| `DATABASE_URL` | — | Postgres URL for seed script |
| `ENCRYPTION_KEY` | hardcoded fallback | 32-char AES encryption key |

Environment is loaded from the **monorepo root** `.env` file, not from `apps/api/.env`. The server uses a `getProjectRoot()` helper to walk up the directory tree to find `pnpm-workspace.yaml`.

---

## Common Development Tasks

### Run the full stack
```bash
pnpm dev
```

### Run only frontend or backend
```bash
pnpm dev:web
pnpm dev:api
```

### Build all packages
```bash
pnpm --filter @pg-workbench/shared build
pnpm --filter @pg-workbench/api build
pnpm --filter @pg-workbench/web build
```

### Seed the test database
```bash
pnpm db:test:seed
# Seeds tables: organizations, users, products, orders, order_items, subscriptions, events
```

### Reset metadata (clear all connections, history, etc.)
```bash
rm ./data/metadata.sqlite
# It will be re-created on next `pnpm dev:api`
```

---

## API Route Map

```
GET    /api/health
GET    /api/connections
POST   /api/connections
PUT    /api/connections/:id
DELETE /api/connections/:id
POST   /api/connections/test            ← test before saving
POST   /api/connections/:id/test        ← test saved connection

GET    /api/connections/:id/databases
GET    /api/connections/:id/schemas
GET    /api/connections/:id/schemas/:schema/tables
GET    /api/connections/:id/schemas/:schema/tables/:table/columns
GET    /api/connections/:id/schema-context
GET    /api/connections/:id/table-rows  ← ?schema=&table=&limit=&offset=&sortBy=&sortDir=&filters=

POST   /api/connections/:id/query
POST   /api/connections/:id/query/safety-check
GET    /api/query-history

GET    /api/saved-queries
POST   /api/saved-queries
PUT    /api/saved-queries/:id
DELETE /api/saved-queries/:id

GET    /api/bookmarks
POST   /api/bookmarks
DELETE /api/bookmarks/:id

GET    /api/settings/:key
POST   /api/settings/:key

GET    /api/ai/config
POST   /api/ai/generate-sql
```

---

## Shared Types

Key types from `packages/shared/src/types.ts`:

```typescript
Connection {
  id, name, host, port, database, username,
  password?,  // only in create/update payloads
  sslMode: 'disable' | 'require' | 'verify-ca' | 'verify-full',
  createdAt, updatedAt
}

SavedQuery { id, name, description, sql, tags[], connectionId?, isFavorite, ... }

Bookmark { id, type: 'table'|'saved_query', label, connectionId, schemaName?, tableName?, savedQueryId? }

QueryHistoryItem { id, connectionId, sql, status: 'success'|'error', errorMessage?, durationMs, rowCount, createdAt }
```

---

## Known Limitations & TODOs

- `App.tsx` is a single large file — refactoring into components is a good first contribution
- Password encryption uses a hardcoded fallback key — OS keychain integration is planned
- No test suite yet (Vitest is planned)
- Complex queries returning multiple result sets only show the last result
- No SSH tunneling support yet
- No data export (CSV/JSON) from table browser

---

## What NOT to Change

- The SQLite schema init in `db.ts` uses `CREATE TABLE IF NOT EXISTS` — safe to re-run
- The `getProjectRoot()` helper is essential — it walks up to find the monorepo root so `.env` loads correctly regardless of working directory
- The `mapRowToConnection()` function must never return the `password_ref` field to the client
