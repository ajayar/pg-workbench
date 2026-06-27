# Architecture Overview

This document describes the technical architecture of PG Workbench.

---

## System Overview

PG Workbench is a **two-process local application**:

```
┌─────────────────────────────────────────────────────────┐
│                    Browser (localhost:5177)              │
│  React + Vite + TypeScript + TailwindCSS + CodeMirror   │
└─────────────────────┬───────────────────────────────────┘
                      │ REST API (JSON over HTTP)
┌─────────────────────▼───────────────────────────────────┐
│                 Express API (localhost:5057)             │
│  Node.js + TypeScript                                   │
│                                                         │
│  ┌───────────────┐  ┌──────────────┐  ┌─────────────┐  │
│  │ PG Connection │  │ SQLite Meta  │  │ OpenRouter  │  │
│  │ Pool Manager  │  │ DB (SQLite3) │  │ AI Client   │  │
│  └──────┬────────┘  └──────────────┘  └─────────────┘  │
│         │                                               │
└─────────┼───────────────────────────────────────────────┘
          │ pg (Node.js PostgreSQL driver)
┌─────────▼────────────────┐
│  User's PostgreSQL Server │
│  (any host/port)          │
└──────────────────────────┘
```

---

## Frontend Architecture

### Technology
- **React 18** with functional components and hooks
- **Vite** for dev server and production bundling
- **TypeScript** (strict mode)
- **TailwindCSS** for utility-first styling
- **CodeMirror 6** for the SQL editor (`@uiw/react-codemirror` + `@codemirror/lang-sql`)
- **Lucide React** for icons

### State Management
The frontend uses **local React state** only — no Redux, Zustand, or Context API. The main `App.tsx` component holds all top-level state:

- `connections` — list of saved Postgres connections
- `activeConnectionId` — currently selected connection (persisted to `localStorage`)
- `tabs` — open table browser and SQL editor tabs
- `sqlQuery` — current SQL editor content
- `queryResult` — last query execution result
- `aiMessages` — AI conversation history

### Component Structure
Currently, the entire UI is in a single `App.tsx` file (intentional MVP simplicity). The major UI regions are:

```
App.tsx
├── Header bar (connection selector, health indicator)
├── Left Sidebar
│   ├── Connections list
│   ├── Bookmarks accordion
│   └── Schema Explorer (schemas → tables → columns)
├── Main Workspace (tabbed)
│   ├── SQL Editor tab
│   │   ├── CodeMirror editor
│   │   ├── AI Assistant panel (toggle)
│   │   └── Results grid / Query History / Saved Queries
│   └── Table Browser tabs (dynamic)
│       ├── Filter toolbar
│       ├── Data grid with sorting
│       └── Row details JSON panel (slide-in)
└── Modals
    ├── Connection form
    └── Save Query dialog
```

---

## Backend Architecture

### Technology
- **Node.js** with ES Modules (`"type": "module"`)
- **Express 4** as the HTTP framework
- **better-sqlite3** for synchronous SQLite access
- **pg** (node-postgres) for PostgreSQL connections
- **TypeScript** compiled with `tsx` for development

### Route Organization
Each resource group has its own Express Router:

| File | Routes |
|---|---|
| `routes/health.ts` | `GET /api/health` |
| `routes/connections.ts` | CRUD for saved connections |
| `routes/introspection.ts` | Schema/table/column discovery, table rows |
| `routes/query.ts` | Query execution and history |
| `routes/saved-queries.ts` | CRUD for saved SQL snippets |
| `routes/bookmarks.ts` | CRUD for table/query bookmarks |
| `routes/settings.ts` | Key-value settings store |
| `routes/ai.ts` | AI config check and SQL generation |

### Service Layer

```
services/
├── postgres/
│   ├── connection-manager.ts  ← PG pool cache (Map<connId:db, pg.Pool>)
│   ├── introspection.ts       ← catalog queries (schemas, tables, columns, FK/PK)
│   └── query-runner.ts        ← safe query execution with timing and history logging
├── metadata/
│   ├── db.ts                  ← SQLite init, schema creation (CREATE TABLE IF NOT EXISTS)
│   └── credential-manager.ts  ← AES-256-CBC encrypt/decrypt for DB passwords
├── ai/
│   └── openrouter.ts          ← OpenRouter API client, prompt construction, mock fallback
└── safety/
    └── sql-safety.ts          ← SQL statement classifier (safe/needs_confirmation/dangerous)
```

---

## Data Storage

### SQLite Metadata Store (`./data/metadata.sqlite`)

All app metadata is stored locally. The schema is auto-created on first launch.

```sql
connections           -- saved PG connection configs (no passwords)
connection_credentials -- AES-encrypted passwords, keyed by connection_id
saved_queries         -- user SQL snippets with tags and favorites
query_history         -- every query execution (sql, status, duration, row_count)
bookmarks             -- table and query shortcuts
settings              -- key/value store (column visibility, AI model config)
ai_conversations      -- AI prompt/response audit log
```

### Credential Storage

Passwords flow through `CredentialManager`:

```
User enters password
       ↓
AES-256-CBC encrypt (key from ENCRYPTION_KEY env or fallback)
       ↓
Store as "enc:<iv_hex>:<ciphertext_hex>" in connection_credentials
       ↓
Never stored in connections table or returned via API
```

When a connection is used:
```
getPoolById(connectionId) 
  → reads connection row (no password)
  → CredentialManager.getPassword(connectionId) → decrypt → pass to pg.Pool
```

---

## AI Integration

### Flow

```
User types natural language prompt
       ↓
POST /api/ai/generate-sql
  { connectionId, prompt, history, lastQuery, lastError, selectedTable }
       ↓
getSchemaContext(pool)  ← full catalog introspection
       ↓
Format compact schema text (schema → tables → columns with PK/FK)
       ↓
OpenRouter API call (gpt-4o-mini or configured model)
  System prompt: strict PostgreSQL-only assistant
  User prompt: schema + conversation history + current request
       ↓
Parse JSON response: { sql, explanation, safety_level, assumptions, ... }
       ↓
classifySQL(sql) ← backend safety double-check
       ↓
Log to ai_conversations table
       ↓
Return to frontend (SQL is NOT auto-executed)
```

### AI Response Schema

```typescript
{
  sql: string,
  explanation: string,
  safety_level: "safe_read_only" | "needs_confirmation" | "destructive_blocked",
  assumptions: string[],
  needs_clarification: boolean,
  clarifying_question: string | null
}
```

---

## SQL Safety Classification

Every query (user-typed or AI-generated) is classified:

| Level | Triggers |
|---|---|
| `safe_read_only` | `SELECT`, `EXPLAIN`, `WITH ... SELECT` |
| `needs_confirmation` | `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `GRANT`, `REVOKE` |
| `dangerous` | `DROP`, `TRUNCATE`, `DELETE` without `WHERE`, `UPDATE` without `WHERE` |

AI-generated queries classified as `dangerous` are **blocked by default** and never sent to the query runner.

---

## Port Allocation

| Service | Port | Notes |
|---|---|---|
| React frontend | 5177 | Vite dev server |
| Express API | 5057 | Backend API |
| Docker test Postgres | 55432 | Avoids conflicts with local Postgres on 5432 |

---

## Environment Variable Resolution

Both the API server and the SQLite DB module use a `getProjectRoot()` helper that walks up the directory tree looking for `pnpm-workspace.yaml`. This ensures `.env` is loaded from the monorepo root regardless of the working directory when the process starts.

---

## Security Considerations

1. **No external data transmission** (except optional OpenRouter AI calls)
2. **Passwords never returned via API** — `mapRowToConnection()` explicitly omits `password_ref`
3. **SQL safety guard** on every execution path
4. **AES encryption** for credentials at rest
5. **CORS enabled** (needed for localhost cross-origin dev setup)
6. **No authentication** — this is a local developer tool by design

---

## Known Technical Debt

- `App.tsx` is ~3,500 lines — needs component extraction
- No automated test suite (Vitest + Playwright planned)
- Default encryption key is a hardcoded string (OS keychain planned)
- `ALTER TABLE bookmarks ADD COLUMN database_name` migration is run at every startup (safe, but noisy)
- Complex multi-statement queries only return the last result set
