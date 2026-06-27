# Changelog

All notable changes to PG Workbench will be documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [0.1.0] — 2026-06-19 (Initial Release)

### Added

#### Core Infrastructure
- pnpm monorepo setup with `apps/web`, `apps/api`, and `packages/shared`
- React + Vite + TypeScript frontend on port `5177`
- Node.js + Express API backend on port `5057`
- SQLite metadata store (auto-created at `./data/metadata.sqlite`)
- Shared TypeScript types and validators package
- Deterministic seed script for test Postgres database (1,700+ rows across 7 tables)

#### Connection Manager
- Add, edit, delete, and test multiple Postgres connections
- AES-256-CBC encrypted password storage via `CredentialManager`
- Test connection before saving (against unsaved config)
- Glassmorphism connection form modal with live test feedback
- Active connection persisted to `localStorage`

#### Schema Explorer
- Collapsible sidebar tree: schemas → tables → columns
- Primary key (🔑) and foreign key (🔗) column indicators
- Lazy-loaded table expansion
- Database selector dropdown per connection

#### SQL Editor
- CodeMirror 6 editor with PostgreSQL syntax highlighting
- `Cmd+Enter` / `Ctrl+Enter` to execute queries
- Query execution with timing and row count
- Execution results grid with column headers
- Error display with full Postgres error messages
- Query history log (click to reload into editor)
- SQL query templates dropdown

#### Table Browser
- Click any table in Schema Explorer to open in a tab
- Multi-tab workspace (persistent SQL Editor + closeable Table Browser tabs)
- Column sorting (click header to toggle ASC → DESC → none)
- Offset-based pagination with configurable page size
- Column-level filters: `=`, `!=`, `>`, `<`, `>=`, `<=`, `LIKE`, `ILIKE`, `IS NULL`, `IS NOT NULL`, `IN`
- Column visibility toggles (persisted to SQLite settings)
- Click row to open JSON details panel (slide-in overlay)
- Foreign key values are clickable links that open the referenced table

#### Saved Queries
- Save any SQL query with name, description, and tags
- Mark queries as favourites (⭐)
- Load saved queries into the editor
- Quick-edit and delete from Saved Queries tab
- Bookmark saved queries to sidebar

#### Bookmarks
- Bookmark tables and saved queries for sidebar quick-access
- Bookmarks grouped by database in a collapsible sidebar section
- Click bookmark to open table or load query

#### AI SQL Shell
- Natural language → PostgreSQL query generation via OpenRouter
- Schema context automatically passed (no raw data sent to AI)
- Multi-turn conversation history
- Structured response: SQL + explanation + safety level + assumptions
- "Insert into Editor" button (never auto-executes)
- Graceful disabled state when `OPENROUTER_API_KEY` is not set
- Context-aware: passes current editor SQL and last error for debugging

#### SQL Safety Guard
- Classifies every query as `safe_read_only`, `needs_confirmation`, or `dangerous`
- AI-generated destructive queries blocked by default
- Backend safety double-check on all AI-generated SQL

---

## Roadmap

See the [README Roadmap section](../README.md#-roadmap) for upcoming features.
