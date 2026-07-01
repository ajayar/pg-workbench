# Contributing to PG Workbench

First off, thanks for taking the time to contribute! 🎉

PG Workbench is a community-driven open source project and all contributions are welcome — whether it's a bug report, a feature suggestion, documentation improvement, or code contribution.

---

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [How to Contribute](#how-to-contribute)
  - [Reporting Bugs](#reporting-bugs)
  - [Suggesting Features](#suggesting-features)
  - [Submitting Pull Requests](#submitting-pull-requests)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Code Style Guidelines](#code-style-guidelines)
- [Commit Message Format](#commit-message-format)

---

## Code of Conduct

This project follows a simple rule: **be kind and respectful**. We welcome contributors of all experience levels. Harassment, discrimination, or hostile behavior of any kind will not be tolerated.

---

## Getting Started

1. **Fork** this repository on GitHub
2. **Clone** your fork locally:
   ```bash
   git clone https://github.com/ajayar/pg-workbench.git
   cd pg-workbench
   ```
3. **Add upstream** remote:
   ```bash
   git remote add upstream https://github.com/ORIGINAL_OWNER/pg-workbench.git
   ```
4. Follow the [Development Setup](#development-setup) steps below

---

## How to Contribute

### Reporting Bugs

Before submitting a bug report, please:

- Check the [existing issues](https://github.com/ajayar/pg-workbench/issues) to avoid duplicates
- Make sure you're on the latest version

When filing a bug report, include:

- **What happened** vs **what you expected**
- **Steps to reproduce**
- Your OS, Node.js version, and Postgres version
- Relevant logs from the terminal

### Suggesting Features

Feature requests are welcome! Please open an issue and:

- Clearly describe the feature and the problem it solves
- Explain why it fits the project's philosophy (local-first, Postgres-only, simple)
- Note that PG Workbench intentionally avoids: cloud sync, multi-user auth, non-Postgres databases

### Submitting Pull Requests

1. Create a **feature branch** from `main`:
   ```bash
   git checkout -b feat/my-feature
   ```
2. Make your changes (see [Code Style Guidelines](#code-style-guidelines))
3. Test your changes locally with `pnpm dev`
4. Push to your fork and **open a Pull Request** against `main`
5. Fill out the PR template with a clear description of what changed and why

**PR guidelines:**

- Keep PRs focused — one feature/fix per PR
- Include screenshots for any UI changes
- Reference related issues with `Closes #123`

---

## Development Setup

### Prerequisites

- Node.js v18+ (v22 recommended)
- pnpm v9+: `npm install -g pnpm`
- PostgreSQL v13+ running locally

### Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Copy env file
cp .env.example .env

# 3. Start the dev servers
pnpm dev
```

The app will be available at:

- Frontend: http://localhost:5177
- API: http://localhost:5057

### Useful Commands

| Command                                    | Description                     |
| ------------------------------------------ | ------------------------------- |
| `pnpm dev`                                 | Start both frontend and backend |
| `pnpm dev:web`                             | Start only the React frontend   |
| `pnpm dev:api`                             | Start only the Express backend  |
| `pnpm --filter @pg-workbench/shared build` | Build the shared types package  |

### Building for production

```bash
pnpm --filter @pg-workbench/shared build
pnpm --filter @pg-workbench/api build
pnpm --filter @pg-workbench/web build
```

---

## Project Structure

```
apps/
  web/src/App.tsx      — Full React frontend (currently a single component)
  api/src/
    routes/            — One Express Router per resource
    services/
      postgres/        — PG pool, introspection, query runner
      metadata/        — SQLite init and CredentialManager
      ai/              — OpenRouter client
      safety/          — SQL safety classifier
packages/
  shared/src/          — Shared TypeScript types and validators
```

See [AGENTS.md](AGENTS.md) for a detailed architectural overview.

---

## Code Style Guidelines

- **TypeScript everywhere** — no `any` unless absolutely unavoidable
- **No unused imports or variables** — the TS compiler is set to error on these
- **Async/await** over promise chains
- **Explicit error handling** — catch errors and return meaningful messages
- **Security-first** — never log or return passwords; use `CredentialManager` for credential operations
- **Comment the non-obvious** — explain the _why_, not the _what_

For the frontend (`App.tsx`):

- Follow the existing React hooks patterns (`useState`, `useEffect`)
- Use Tailwind CSS utility classes (already configured)
- Lucide React for icons

For the backend (Express routes):

- Handle errors with `try/catch` and return `{ error: string }` with appropriate HTTP status codes
- Validate input before processing
- Keep routes thin — move logic into service files

---

## Commit Message Format

We use [Conventional Commits](https://www.conventionalcommits.org/) style:

```
type(scope): short description

[optional body]

[optional footer]
```

**Types:**

- `feat` — new feature
- `fix` — bug fix
- `docs` — documentation only
- `style` — formatting, no logic change
- `refactor` — code restructuring
- `test` — adding tests
- `chore` — build scripts, dependency updates

**Examples:**

```
feat(table-browser): add CSV export button
fix(ai): handle OpenRouter timeout gracefully
docs: update README quick start steps
refactor(api): extract connection mapper to shared helper
```

---

## Good First Issues

If you're new to the project, look for issues tagged [`good first issue`](https://github.com/ajayar/pg-workbench/labels/good%20first%20issue). These are well-scoped tasks that don't require deep knowledge of the codebase.

Some areas that need help:

- **Refactoring `App.tsx`** into smaller components
- **Writing tests** with Vitest
- **Improving error messages** across the UI
- **Adding keyboard shortcuts** for common actions
- **Improving accessibility** (ARIA labels, keyboard navigation)

---

Thank you for contributing to PG Workbench! 🐘
