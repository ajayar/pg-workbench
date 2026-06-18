# pg-workbench

A local-first, Postgres-only web database GUI client.

## Tech Stack
- **Frontend**: React + Vite + TypeScript (running on port `5177`)
- **Backend**: Express API (running on port `5057`)
- **Metadata**: SQLite database initialized locally at `./data/metadata.sqlite`
- **Postgres driver**: pg
- **AI Integration**: OpenRouter API key configuration in `.env`

---

## Setup Instructions

### 1. Prerequisites
- **Node.js**: v18+ (v22.14.0 recommended)
- **pnpm**: v9+ (v10.15.1 recommended)
- **PostgreSQL**: A local Postgres server running on port `5432`

### 2. Configure Environment
Copy `.env.example` to `.env` (it has already been created for you locally):
```bash
cp .env.example .env
```

Ensure your `.env` contains:
- `DATABASE_URL`: Connection URL for your Postgres instance.
- `OPENROUTER_API_KEY`: Your OpenRouter API key (optional, for AI shell).

### 3. Install Dependencies
Run from the root directory:
```bash
pnpm install
```

### 4. Create and Seed Database
Make sure PostgreSQL is running, then run the seed script to create test tables (`organizations`, `users`, etc.) and populate deterministic data (1000+ records):
```bash
pnpm db:test:seed
```

### 5. Start the Application
To run both backend and frontend concurrently:
```bash
pnpm dev
```

- Frontend: [http://localhost:5177](http://localhost:5177)
- Backend health check: [http://localhost:5057/api/health](http://localhost:5057/api/health)

---

## Workspace Structure
- `apps/web`: React client with Tailwind CSS.
- `apps/api`: Node.js Express server routing connection schema introspection, query runs, and AI.
- `packages/shared`: Shared types and validators package.
- `docker/`: Holds local DB schemas and seeding commands (`seed.sql`).
- `data/`: Location of the SQLite metadata database.
