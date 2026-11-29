# Option Chain Learning Tool

Option-chain and market-analysis tool for Zerodha Kite users, for the owner's
personal use (ADR-021). Rules: [CLAUDE.md](CLAUDE.md). Design and progress:
[docs/](docs/) - start with [docs/DEVELOPMENT_PROGRESS.md](docs/DEVELOPMENT_PROGRESS.md).

## Layout

The repository is a monorepo split across two branches (owner decision; AS-1):

| Path                  | Branch     | What                                                       |
| --------------------- | ---------- | ---------------------------------------------------------- |
| `extension/`          | `frontend` | Chrome MV3 extension (React 18 + Vite + TypeScript)        |
| `packages/analytics/` | `frontend` | Pure TypeScript analytics engine                           |
| `packages/shared/`    | `frontend` | Shared zod schemas, message types, error codes             |
| `backend/`            | `backend`  | Java 21 + Spring Boot 3.5 + MySQL 8.4 (accounts only - A1) |
| `docs/`               | both       | Analysis, design, decisions, progress                      |
| `scripts/`            | both       | Git hooks and tooling scripts                              |

## Prerequisites

| Tool     | Version                                        | Used on  |
| -------- | ---------------------------------------------- | -------- |
| Node.js  | 22.23.5 (`.nvmrc`)                             | frontend |
| pnpm     | 12.21.0 (via Corepack, `packageManager` field) | frontend |
| JDK      | 21                                             | backend  |
| Maven    | via `backend/mvnw` (no global install needed)  | backend  |
| Docker   | later steps (MySQL, Testcontainers)            | backend  |
| gitleaks | 8.30.1 (`scripts/install-gitleaks.sh`)         | both     |

## First-time setup

```bash
scripts/install-gitleaks.sh
scripts/install-hooks.sh
```

### Frontend branch

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
```

### Backend branch

```bash
cd backend
./mvnw verify
```

## How to run

- Extension: see [extension/README.md](extension/README.md) - `pnpm --filter @ocl/extension build`, then load `extension/dist` unpacked (dev: `pnpm --filter @ocl/extension dev`).
- Backend locally: _placeholder - added with the backend skeleton and docker-compose._
- Tests: see [docs/TEST_STRATEGY.md](docs/TEST_STRATEGY.md); commands added as test suites land.

## Secrets

Never commit secrets. Copy `*.env.example` to `.env` locally (git-ignored) and
fill values there. The pre-commit hook runs gitleaks on staged changes.
