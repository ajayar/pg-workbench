# Self-Test Report

This report tracks verification results for each development phase.

---

## Phase 0 — Project Setup
**Date/Time**: 2026-06-18
**What was implemented**:
- Monorepo structure setup using `pnpm` workspaces
- Vite + React + TS frontend on port `5177`
- Express API backend on port `5057` with health endpoint
- Shared package containing types and validation functions
- Deterministic seeding script for Postgres containing schema structures and 1700+ rows of test data
- Local SQLite metadata DB initializer

**Commands run**:
- `pnpm install` (approved `better-sqlite3` and `esbuild` builds)
- `pnpm db:test:seed`
- `psql "postgresql://postgres:postgres@localhost:5432/pg_workbench" -c "..."`
- `pnpm dev:api` (Express backend API)
- `pnpm dev:web` (React web frontend client)
- `curl http://localhost:5057/api/health`
- `curl http://localhost:5177/`

**What passed**:
- Seeding process creates the PostgreSQL schemas and populates exactly:
  - 5 organizations
  - 50 users
  - 10 products
  - 200 orders
  - 500 order_items
  - 5 subscriptions
  - 1000 events
- Database connection paths properly resolve to the root directory for SQLite `./data/metadata.sqlite`.
- Express API server runs on port `5057` and backend health returns `status: ok`.
- React frontend Vite dev server runs on port `5177` and serves the welcome page successfully.

**What failed**:
- Seeding product UUID was 35 characters instead of 36 (caused `invalid input syntax for type uuid`).
- Seeding dates without padding days with leading zeros (caused `RangeError: Invalid time value`).

**What was fixed**:
- Changed product UUID padding in `seed-db.ts` to output correct 36 character format.
- Added `String(...).padStart(2, '0')` to order and event dates in `seed-db.ts` to ensure valid ISO 8601 formatting.
- Fixed relative path resolutions for environment variables and SQLite databases by implementing a dynamic root-finding helper in backend servers.

**Remaining limitations**:
- Setup requires a running local PostgreSQL instance on port `5432` with a `pg_workbench` database (no Docker container is managed by the app as per user instructions).

**Next step**:
- Phase 1 — Connection Manager
