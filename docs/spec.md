# PG Workbench MVP — Agent Execution Spec

## 0. Mission

You are an expert full-stack product engineer. Your task is to build a working MVP of an open-source, Postgres-only GUI database client.

The product is a local-first web application that runs on dedicated localhost ports and connects to a local Postgres database for testing. Later, this web app may be packaged as a desktop app using Tauri or Electron, but for now the priority is to build a working local web product.

The app should allow a developer to:

- Add and test Postgres connections
- Browse schemas, tables, and columns
- View table rows
- Run SQL queries
- Save queries
- View query history
- Bookmark important tables and queries
- Use an AI SQL shell powered by OpenRouter
- Test everything against a real local Postgres database

The goal is not to build a perfect enterprise database IDE. The goal is to build a clean, working, maintainable MVP.

---

## 1. Product Name

Use the temporary internal name:

```txt
pg-workbench
```

Do not spend time on branding, logo, landing page, marketing site, or visual polish beyond what is needed for a usable MVP.

---

## 2. Core Product Philosophy

This product should be:

- Postgres-only
- Local-first
- Open-source friendly
- Developer/founder friendly
- Simple to run
- Easy to maintain
- AI-native, but not AI-dependent
- Safe by default
- Built in phases
- Tested against a real local Postgres instance

Avoid over-engineering.

Do not implement:

- MySQL support
- SQLite database browsing support
- SQL Server support
- MongoDB support
- Authentication
- Billing
- Cloud sync
- Team collaboration
- Plugin system
- ER diagrams
- Hosted SaaS mode
- Desktop packaging in this phase
- Complex enterprise permissions
- Multi-user accounts

---

## 3. Recommended Tech Stack

Use this stack unless there is a very strong reason not to:

```txt
Frontend: React + Vite + TypeScript
Styling: Tailwind CSS
Backend: Node.js + Express or Fastify
Postgres driver: pg
Local metadata store: SQLite
SQLite helper: Drizzle ORM or Prisma
AI provider: OpenRouter
Package manager: pnpm
Testing: Vitest + Playwright where useful
Local test DB: Docker Compose Postgres
```

For the SQL editor:

```txt
Preferred: CodeMirror 6
Alternative: Monaco Editor
```

For result tables:

```txt
MVP: Simple table or TanStack Table
Later: virtualized grid / Glide Data Grid
```

---

## 4. Port Allocation

This app must not conflict with other localhost applications.

Use dedicated ports in the 5000 range:

```txt
Frontend web app: http://localhost:5177
Backend API: http://localhost:5057
Postgres Docker test DB: localhost:55432
```

Do not use default Postgres port `5432` for Docker testing, because the user may already have another local Postgres running.

The Docker Postgres container should expose:

```txt
container port: 5432
host port: 55432
```

---

## 5. Environment Variables

Create `.env.example` at the repo root.

```env
# App ports
WEB_PORT=5177
API_PORT=5057

# Local metadata SQLite
LOCAL_METADATA_DB=./data/metadata.sqlite

# OpenRouter AI
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-4o-mini

# Test Postgres database
TEST_PG_HOST=localhost
TEST_PG_PORT=55432
TEST_PG_DATABASE=pgworkbench_agent_test
TEST_PG_USER=postgres
TEST_PG_PASSWORD=postgres
TEST_PG_SSL=false
```

The app should work without `OPENROUTER_API_KEY`. In that case, the AI shell should show a friendly disabled state.

---

## 6. Target Repo Structure

Create a practical monorepo:

```txt
pg-workbench/
  apps/
    web/
      src/
        components/
        pages/
        hooks/
        lib/
        api/
        styles/
      index.html
      vite.config.ts
      package.json

    api/
      src/
        index.ts
        routes/
          connections.ts
          introspection.ts
          query.ts
          saved-queries.ts
          history.ts
          bookmarks.ts
          ai.ts
        services/
          postgres/
            connection-manager.ts
            introspection.ts
            query-runner.ts
          metadata/
            db.ts
            schema.ts
            migrations/
          ai/
            openrouter.ts
            prompts.ts
            schema-context.ts
          safety/
            sql-safety.ts
        types/
      package.json

  packages/
    shared/
      src/
        types.ts
        validators.ts
      package.json

  docker/
    seed.ts
    seed.sql

  docs/
    architecture.md
    testing.md

  data/
    .gitkeep

  SELF_TEST_REPORT.md
  README.md
  SPEC.md
  docker-compose.yml
  pnpm-workspace.yaml
  package.json
  .env.example
  .gitignore
```

If a simpler structure is needed, keep it simple, but preserve clear separation between:

- web frontend
- local API backend
- shared types
- Docker test DB
- metadata store
- self-test documentation

---

## 7. MVP Features

### 7.1 Connection Manager

Implement:

- Add Postgres connection
- Edit connection
- Delete connection
- Test connection
- List saved connections
- Select active connection

Connection fields:

```txt
id
name
host
port
database
username
password
sslMode
createdAt
updatedAt
```

For MVP, password can be stored in local SQLite only behind a `CredentialManager` abstraction. Do not scatter credentials in random files. Add a TODO for later OS keychain support.

The code must isolate credential handling so that future secure storage can be added.

---

### 7.2 Schema Explorer

For the active connection, show:

- schemas
- tables
- columns

Column metadata should include:

```txt
column name
data type
nullable
default value
primary key flag if available
foreign key flag if available
```

The sidebar should support:

- expanding schema
- expanding table
- clicking table to open table browser
- basic refresh

Use lazy loading where reasonable.

---

### 7.3 Table Browser

Implement:

- Open selected table
- Show first 100 rows by default
- Allow changing limit
- Refresh table
- Show columns
- Show empty state if no rows
- Show errors clearly

Do not implement inline editing in MVP unless all required features are complete.

---

### 7.4 SQL Editor

Implement:

- SQL editor
- Run SQL
- Show result grid
- Show row count
- Show execution duration
- Show errors clearly
- Store successful and failed query executions in history
- Allow loading saved/history queries into editor

For MVP, support running the full query in the editor. If easy, support selected text execution.

---

### 7.5 Query History

Store every query execution locally.

Fields:

```txt
id
connectionId
sql
status
errorMessage
durationMs
rowCount
createdAt
```

UI:

- Show recent query history
- Click history item to load SQL into editor
- Indicate success/error

---

### 7.6 Saved Queries

Saved query fields:

```txt
id
name
description
sql
tags
connectionId nullable
createdAt
updatedAt
lastRunAt nullable
isFavorite boolean
```

Implement:

- Create saved query
- List saved queries
- Load saved query into editor
- Update saved query
- Delete saved query
- Mark favorite

---

### 7.7 Bookmarks

Support bookmarking:

- table
- saved query

Bookmark fields:

```txt
id
type
label
connectionId
schemaName nullable
tableName nullable
savedQueryId nullable
createdAt
```

UI:

- Show bookmarks in sidebar
- Click table bookmark to open table
- Click query bookmark to load query into editor

---

### 7.8 AI SQL Shell

Implement an AI shell where the user types a natural language request and receives generated SQL.

Flow:

1. User enters natural language question.
2. App collects compact schema context from the active connection.
3. App sends prompt to OpenRouter.
4. AI returns structured JSON.
5. UI shows:
   - generated SQL
   - explanation
   - assumptions
   - safety level

6. App does not auto-run AI-generated SQL.
7. User may insert SQL into editor.
8. User may explicitly run it after reviewing.

If `OPENROUTER_API_KEY` is missing:

- AI panel should be visible but disabled
- Show message: “Add OPENROUTER_API_KEY to enable AI SQL generation.”

Never send actual table rows to AI in MVP. Only send schema metadata.

---

## 8. AI SQL Prompt Rules

The AI shell must generate PostgreSQL SQL only.

The AI system prompt should enforce:

```txt
You are an expert PostgreSQL assistant.

You generate SQL only for PostgreSQL.

Use only the schema provided by the application.

Do not invent tables or columns.

If the user's request is ambiguous, ask a clarification question instead of guessing.

Prefer read-only SELECT queries.

Never generate destructive SQL unless the user explicitly asks.

Never request database credentials.

Never ask for raw table data unless absolutely necessary.

Return strict JSON only.

Do not wrap SQL in markdown fences.

The response must match this JSON shape:

{
  "sql": "SELECT ...",
  "explanation": "Short explanation of what the query does.",
  "safety_level": "safe_read_only | needs_confirmation | destructive_blocked",
  "assumptions": ["assumption 1"],
  "needs_clarification": false,
  "clarifying_question": null
}
```

If clarification is needed:

```json
{
  "sql": "",
  "explanation": "",
  "safety_level": "safe_read_only",
  "assumptions": [],
  "needs_clarification": true,
  "clarifying_question": "Which date range should I use?"
}
```

The app must parse the AI response as JSON.

If parsing fails, show a friendly error and display the raw response in a collapsible debug section.

---

## 9. SQL Safety Guard

Implement a SQL safety classifier.

Classify SQL as:

```txt
safe_read_only
needs_confirmation
dangerous
blocked
```

Rules:

Safe:

```sql
SELECT ...
WITH ... SELECT ...
EXPLAIN SELECT ...
```

Needs confirmation:

```sql
CREATE ...
ALTER ...
UPDATE ...
DELETE ...
INSERT ...
GRANT ...
REVOKE ...
```

Dangerous:

```sql
DROP ...
TRUNCATE ...
```

Stronger warning:

```sql
DELETE FROM table;
UPDATE table SET column = value;
```

Specifically detect:

- DELETE without WHERE
- UPDATE without WHERE
- DROP
- TRUNCATE
- ALTER
- GRANT
- REVOKE

AI-generated destructive or write queries should be blocked by default unless the user explicitly overrides.

Never auto-run AI-generated SQL.

Show confirmation dialog for non-read-only SQL.

---

## 10. Local Metadata SQLite Schema

Use SQLite for local app metadata.

Suggested tables:

### connections

```sql
CREATE TABLE connections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER NOT NULL,
  database_name TEXT NOT NULL,
  username TEXT NOT NULL,
  password_ref TEXT,
  ssl_mode TEXT DEFAULT 'disable',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

For MVP, `password_ref` may reference an encrypted or locally stored secret. If secure storage is not implemented yet, use a clearly isolated credential manager and document the limitation.

### saved_queries

```sql
CREATE TABLE saved_queries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  sql_body TEXT NOT NULL,
  tags_json TEXT,
  connection_id TEXT,
  is_favorite INTEGER DEFAULT 0,
  last_run_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### query_history

```sql
CREATE TABLE query_history (
  id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL,
  sql_body TEXT NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT,
  duration_ms INTEGER,
  row_count INTEGER,
  created_at TEXT NOT NULL
);
```

### bookmarks

```sql
CREATE TABLE bookmarks (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  label TEXT NOT NULL,
  connection_id TEXT,
  schema_name TEXT,
  table_name TEXT,
  saved_query_id TEXT,
  created_at TEXT NOT NULL
);
```

### settings

```sql
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### ai_conversations

```sql
CREATE TABLE ai_conversations (
  id TEXT PRIMARY KEY,
  connection_id TEXT,
  user_prompt TEXT NOT NULL,
  schema_context_json TEXT,
  ai_response_json TEXT,
  generated_sql TEXT,
  created_at TEXT NOT NULL
);
```

Keep this simple. Avoid unnecessary local metadata tables.

---

## 11. Backend API Routes

Implement local backend routes.

Base URL:

```txt
http://localhost:5057/api
```

Suggested routes:

### Health

```txt
GET /api/health
```

Returns app status.

### Connections

```txt
GET /api/connections
POST /api/connections
PUT /api/connections/:id
DELETE /api/connections/:id
POST /api/connections/:id/test
```

### Introspection

```txt
GET /api/connections/:id/schemas
GET /api/connections/:id/schemas/:schema/tables
GET /api/connections/:id/schemas/:schema/tables/:table/columns
GET /api/connections/:id/schema-context
```

### Table Browser

```txt
GET /api/connections/:id/table-rows?schema=public&table=users&limit=100
```

### Query Execution

```txt
POST /api/connections/:id/query
POST /api/connections/:id/query/safety-check
```

### Saved Queries

```txt
GET /api/saved-queries
POST /api/saved-queries
PUT /api/saved-queries/:id
DELETE /api/saved-queries/:id
```

### Query History

```txt
GET /api/query-history
```

### Bookmarks

```txt
GET /api/bookmarks
POST /api/bookmarks
DELETE /api/bookmarks/:id
```

### AI

```txt
POST /api/ai/generate-sql
```

---

## 12. Postgres Introspection Queries

Use Postgres catalog tables and information_schema.

The app should discover:

- schemas
- tables
- columns
- primary keys
- foreign keys
- indexes later if easy

Use safe read-only metadata queries.

Schemas:

```sql
SELECT schema_name
FROM information_schema.schemata
WHERE schema_name NOT IN ('pg_catalog', 'information_schema')
ORDER BY schema_name;
```

Tables:

```sql
SELECT table_schema, table_name, table_type
FROM information_schema.tables
WHERE table_schema = $1
ORDER BY table_name;
```

Columns:

```sql
SELECT
  c.table_schema,
  c.table_name,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default,
  c.ordinal_position
FROM information_schema.columns c
WHERE c.table_schema = $1
  AND c.table_name = $2
ORDER BY c.ordinal_position;
```

Primary keys:

```sql
SELECT
  kcu.table_schema,
  kcu.table_name,
  kcu.column_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
 AND tc.table_schema = kcu.table_schema
WHERE tc.constraint_type = 'PRIMARY KEY'
  AND kcu.table_schema = $1
  AND kcu.table_name = $2;
```

Foreign keys:

```sql
SELECT
  kcu.table_schema,
  kcu.table_name,
  kcu.column_name,
  ccu.table_schema AS foreign_table_schema,
  ccu.table_name AS foreign_table_name,
  ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
 AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage ccu
  ON ccu.constraint_name = tc.constraint_name
 AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND kcu.table_schema = $1
  AND kcu.table_name = $2;
```

Be careful with quoted identifiers. Use parameterized queries wherever possible.

---

## 13. Docker Test Database

Create `docker-compose.yml` with Postgres using a non-standard host port.

```yaml
services:
  postgres:
    image: postgres:16
    container_name: pg_workbench_test_db
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: pgworkbench_agent_test
    ports:
      - "55432:5432"
    volumes:
      - pg_workbench_test_data:/var/lib/postgresql/data

volumes:
  pg_workbench_test_data:
```

Create seed script that creates the following tables:

### organizations

```txt
id UUID primary key
name text
plan text
created_at timestamptz
```

### users

```txt
id UUID primary key
organization_id UUID references organizations(id)
email text unique
name text
role text
metadata jsonb
created_at timestamptz
```

### products

```txt
id UUID primary key
name text
price_cents integer
active boolean
created_at timestamptz
```

### orders

```txt
id UUID primary key
organization_id UUID references organizations(id)
user_id UUID references users(id)
status text
total_cents integer
created_at timestamptz
```

### order_items

```txt
id UUID primary key
order_id UUID references orders(id)
product_id UUID references products(id)
quantity integer
unit_price_cents integer
```

### subscriptions

```txt
id UUID primary key
organization_id UUID references organizations(id)
status text
current_period_start timestamptz
current_period_end timestamptz
created_at timestamptz
```

### events

```txt
id UUID primary key
user_id UUID references users(id)
event_type text
properties jsonb
created_at timestamptz
```

Create indexes:

```sql
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_organization_id ON users(organization_id);
CREATE INDEX idx_orders_organization_id ON orders(organization_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_created_at ON orders(created_at);
CREATE INDEX idx_events_user_id ON events(user_id);
CREATE INDEX idx_events_event_type ON events(event_type);
CREATE INDEX idx_events_created_at ON events(created_at);
```

Populate deterministic sample data:

```txt
5 organizations
50 users
10 products
200 orders
500 order_items
5 subscriptions
1000 events
```

Seed data should be realistic enough to test:

- table browsing
- joins
- aggregations
- filtering by date
- JSONB columns
- foreign keys
- primary keys
- indexes
- AI-generated SQL

---

## 14. Required Example Saved Queries for Testing

The seed/setup process should optionally create example saved queries in local metadata:

```sql
SELECT * FROM users LIMIT 20;
```

```sql
SELECT
  o.name AS organization,
  COUNT(*) AS user_count
FROM organizations o
JOIN users u ON u.organization_id = o.id
GROUP BY o.name
ORDER BY user_count DESC;
```

```sql
SELECT
  DATE_TRUNC('month', created_at) AS month,
  SUM(total_cents) / 100.0 AS revenue
FROM orders
GROUP BY month
ORDER BY month;
```

```sql
SELECT
  event_type,
  COUNT(*) AS count
FROM events
GROUP BY event_type
ORDER BY count DESC;
```

---

## 15. Self-Test Contract

You are not allowed to mark a phase complete unless you have tested it.

Maintain a file:

```txt
SELF_TEST_REPORT.md
```

After every phase, update it with:

```txt
Phase name
Date/time
What was implemented
Commands run
What passed
What failed
What was fixed
Remaining limitations
Next step
```

The local Docker Postgres test database must be used to verify real functionality.

Do not rely only on mocked tests.

For AI functionality:

- Unit tests should mock OpenRouter.
- Live OpenRouter test should be optional.
- Only run live AI test if `OPENROUTER_API_KEY` exists.
- Never send actual table rows to AI in MVP.
- Only send schema metadata.

---

## 16. Required Test Commands

Add scripts to root `package.json` where appropriate:

```json
{
  "scripts": {
    "dev": "pnpm -r dev",
    "dev:web": "pnpm --filter web dev",
    "dev:api": "pnpm --filter api dev",
    "db:test:up": "docker compose up -d",
    "db:test:down": "docker compose down",
    "db:test:seed": "pnpm --filter api seed:test-db",
    "test": "pnpm -r test",
    "test:api": "pnpm --filter api test",
    "test:web": "pnpm --filter web test",
    "self-test": "pnpm db:test:up && pnpm db:test:seed && pnpm test"
  }
}
```

Adjust exact package names if needed.

---

## 17. Development Phases

Implement in strict phases.

Do not jump ahead.

### Phase 0 — Project Setup

Tasks:

- Create repo structure
- Setup pnpm workspace
- Setup Vite React frontend on port `5177`
- Setup API backend on port `5057`
- Setup shared package
- Setup Docker Compose Postgres on host port `55432`
- Setup seed script
- Setup SQLite metadata DB
- Create README
- Create `.env.example`
- Create `SELF_TEST_REPORT.md`

Acceptance criteria:

- `pnpm install` works
- `pnpm dev:web` starts frontend on `5177`
- `pnpm dev:api` starts backend on `5057`
- `GET /api/health` works
- `docker compose up -d` starts Postgres
- seed script creates test tables and sample data

Do not proceed until this phase works.

---

### Phase 1 — Connection Manager

Tasks:

- Implement local metadata table for connections
- Implement connection CRUD API
- Implement test connection API
- Implement frontend connection form
- Implement saved connection list
- Allow selecting active connection

Acceptance criteria:

- User can add test DB connection:
  - host: localhost
  - port: 55432
  - database: pgworkbench_agent_test
  - username: postgres
  - password: postgres

- Test connection succeeds
- Invalid connection fails with clear error
- Connection persists in SQLite

---

### Phase 2 — Schema Explorer

Tasks:

- Implement schema introspection APIs
- Implement schemas/tables/columns sidebar
- Show column metadata
- Show PK/FK markers if available

Acceptance criteria:

- App shows public schema
- App shows all seeded tables:
  - organizations
  - users
  - products
  - orders
  - order_items
  - subscriptions
  - events

- App shows columns and data types
- App detects primary keys
- App detects foreign keys

---

### Phase 3 — SQL Editor and Query Execution

Tasks:

- Add SQL editor
- Add run query button
- Implement query execution API
- Show result table
- Show errors
- Store query history

Acceptance criteria:

- `SELECT * FROM users LIMIT 10;` works
- Invalid SQL shows error
- Query duration is shown
- Row count is shown
- Query history is stored

---

### Phase 4 — Table Browser

Tasks:

- Clicking table opens table browser
- Fetch first 100 rows
- Allow changing limit
- Refresh table

Acceptance criteria:

- User can open users table
- User can open orders table
- User can open events table
- Limit works
- Refresh works

---

### Phase 5 — Saved Queries

Tasks:

- Create saved query API
- List saved queries
- Load saved query into editor
- Update saved query
- Delete saved query
- Favorite saved query

Acceptance criteria:

- User can save current SQL
- User can reload saved SQL
- User can update saved query
- User can delete saved query
- Saved queries persist after restart

---

### Phase 6 — Bookmarks

Tasks:

- Bookmark table
- Bookmark saved query
- Sidebar bookmarks section
- Clicking bookmark navigates correctly

Acceptance criteria:

- Bookmark users table
- Bookmark revenue saved query
- Click table bookmark opens table browser
- Click query bookmark opens SQL editor with query loaded

---

### Phase 7 — AI SQL Shell

Tasks:

- Add AI shell panel
- Collect compact schema context
- Create OpenRouter service
- Create AI prompt
- Parse structured JSON
- Show generated SQL, explanation, assumptions, safety level
- Insert generated SQL into editor
- Do not auto-run SQL

Acceptance criteria:

- If no OpenRouter key, UI shows disabled state
- Mock AI test works
- If key exists, live AI generation works
- AI can answer:
  - “Show users created in the last 30 days”
  - “Show monthly revenue”
  - “Find top event types”
  - “Show organizations with the most users”

- AI receives only schema metadata, not table rows

---

### Phase 8 — SQL Safety Guard

Tasks:

- Implement SQL safety classifier
- Add API safety check
- Add frontend warning/confirmation
- Block AI-generated destructive SQL by default

Acceptance criteria:

- SELECT is allowed
- DROP is marked dangerous
- TRUNCATE is marked dangerous
- DELETE requires confirmation
- UPDATE requires confirmation
- DELETE without WHERE gets strong warning
- UPDATE without WHERE gets strong warning
- AI-generated write query is not auto-run

---

### Phase 9 — Polish and Documentation

Tasks:

- Update README
- Update testing docs
- Update architecture docs
- Add known limitations
- Add manual QA checklist
- Ensure clean startup process

Acceptance criteria:

- New developer can run app from README
- Local test DB setup is documented
- Known limitations are honest
- SELF_TEST_REPORT.md is complete

---

## 18. Manual QA Checklist

At the end, verify manually:

```txt
[ ] Frontend opens at http://localhost:5177
[ ] Backend health works at http://localhost:5057/api/health
[ ] Docker Postgres runs on localhost:55432
[ ] Test DB is seeded
[ ] User can add local test connection
[ ] User can test connection successfully
[ ] User can browse public schema
[ ] User can see seeded tables
[ ] User can see columns
[ ] User can open users table
[ ] User can open orders table
[ ] User can run SELECT query
[ ] User can see query results
[ ] Invalid SQL shows error
[ ] Query history is saved
[ ] Saved query can be created
[ ] Saved query can be loaded
[ ] Saved query can be deleted
[ ] Table bookmark works
[ ] Query bookmark works
[ ] AI shell disabled gracefully without key
[ ] AI shell works with OPENROUTER_API_KEY
[ ] AI-generated SQL is not auto-run
[ ] Destructive SQL warning works
[ ] DELETE without WHERE strong warning works
[ ] UPDATE without WHERE strong warning works
```

---

## 19. Important Engineering Rules

Follow these rules strictly:

- Build working software, not just scaffolding.
- Keep the product Postgres-only.
- Keep code simple.
- Avoid premature abstraction.
- Prefer clear modules over clever architecture.
- Test against real local Postgres.
- Update `SELF_TEST_REPORT.md` after every phase.
- Do not mark a phase complete without running tests.
- Do not silently skip failed tests.
- Do not claim OpenRouter works unless tested or clearly marked as mocked.
- Do not send actual table data to AI.
- Do not auto-run AI-generated SQL.
- Do not store credentials in logs.
- Do not use ports outside the specified range unless there is a documented conflict.
- Do not use default Postgres port `5432` for the Docker test database.
- Do not implement unrelated features.

---

## 20. Initial User Flow

The first working MVP should support this flow:

1. User starts Docker Postgres test DB.
2. User runs seed script.
3. User starts backend on port `5057`.
4. User starts frontend on port `5177`.
5. User opens app.
6. User adds connection:
   - name: Local Agent Test DB
   - host: localhost
   - port: 55432
   - database: pgworkbench_agent_test
   - username: postgres
   - password: postgres

7. User tests connection.
8. User sees schema explorer.
9. User clicks `users` table.
10. User sees rows.
11. User opens SQL editor.
12. User runs:

```sql
SELECT * FROM users LIMIT 10;
```

13. User saves the query.
14. User bookmarks the users table.
15. User asks AI:

```txt
Show monthly revenue from orders.
```

16. AI generates SQL.
17. User reviews SQL.
18. User inserts SQL into editor.
19. User runs it manually.
20. Query result is shown.

This is the MVP success path.

---

## 21. Final Deliverable

The final deliverable should be a working local web app with:

- frontend running on `5177`
- backend running on `5057`
- Docker Postgres running on `55432`
- seeded test database
- SQLite local metadata
- connection manager
- schema explorer
- table browser
- SQL editor
- query execution
- query history
- saved queries
- bookmarks
- AI SQL shell
- SQL safety guard
- README
- `.env.example`
- `SELF_TEST_REPORT.md`

Before writing code, first output:

1. Final repo structure
2. Local metadata schema
3. API route plan
4. Testing plan
5. Phase 0 checklist

Then implement Phase 0 only.

After Phase 0 is complete and tested, update `SELF_TEST_REPORT.md`.

Do not proceed to Phase 1 until Phase 0 is verified.
