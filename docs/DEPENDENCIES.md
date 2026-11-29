# Dependency Register (CLAUDE.md W8)

Every dependency and build tool: exact version, purpose, licence, alternatives.
Versions were chosen on 2026-11-29 as the newest release that was at least
two weeks old and compatible with the rest of the set (supply-chain caution).

## Frontend branch (pnpm workspace, root devDependencies)

| Name | Version | Purpose | Licence | Alternatives considered | Added |
|---|---|---|---|---|---|
| pnpm (package manager, via Corepack) | 12.21.0 | Workspaces, strict lockfile (ADR-024) | MIT | npm 10 workspaces, Yarn 4 | Step 2.1 |
| typescript | 6.0.3 | Type checking (strict) | Apache-2.0 | 7.0.2 rejected: typescript-eslint 8.72.2 supports `<6.1.0` only | Step 2.1 |
| eslint | 10.15.0 | Linting | MIT | Biome (fewer type-aware rules) | Step 2.1 |
| @eslint/js | 10.0.1 | ESLint recommended rules | MIT | - | Step 2.1 |
| typescript-eslint | 8.72.2 | Type-aware TS rules (strictTypeChecked) | MIT | - | Step 2.1 |
| eslint-config-prettier | 10.1.8 | Turns off rules that conflict with Prettier | MIT | 10.1.9 too new (2026-11-27) | Step 2.1 |
| prettier | 3.10.1 | Formatting (TS/JSON/YAML; Markdown excluded) | MIT | dprint | Step 2.1 |
| globals | 17.14.0 | Global variable sets for ESLint | MIT | - | Step 2.1 |

| @types/node | 22.20.5 | Node types for build/test tooling | MIT | - | Step 2.2 |

## Frontend branch - `extension` package (Step 2.2)

| Name | Version | Purpose | Licence | Alternatives considered |
|---|---|---|---|---|
| react / react-dom | 18.3.1 | UI (ADR-009, U-24) | MIT | React 19 (U-24: stay on 18) |
| zod | 4.6.7 (also in `@ocl/shared`) | Runtime validation of every message (F1, F3) | MIT | valibot |
| vite | 8.3.8 | Bundler/dev server | MIT | - |
| @vitejs/plugin-react | 6.3.0 | React support for Vite | MIT | - |
| @crxjs/vite-plugin | 3.0.0 | MV3 build + dev hot reload (ADR-011) | MIT | plain multi-entry Vite (fallback) |
| @types/chrome | 0.3.7 | `chrome.*` API types | MIT | - |
| @types/react / @types/react-dom | 18.3.31 / 18.3.7 | React 18 types | MIT | - |
| @playwright/test | 1.63.0 | E2E tests loading the real extension; same version as the pre-installed Chromium build 1243 | Apache-2.0 | Puppeteer |

Runtime: Node.js 22.23.5 (`.nvmrc`; engines `>=22.13.0 <23`). U-3: Node 22
leaves maintenance in 2027 - moving to the current LTS line is a later decision.

## Backend branch (Maven)

| Name | Version | Purpose | Licence | Alternatives considered | Added |
|---|---|---|---|---|---|
| spring-boot-starter-parent (BOM) | 3.5.16 | Dependency + plugin management (ADR-010, U-25) | Apache-2.0 | Boot 4.x (U-25: stay on 3.5) | Step 2.1 |
| Maven (via wrapper) | 3.9.11, SHA-256 pinned | Build tool | Apache-2.0 | Gradle | Step 2.1 |
| maven-wrapper-plugin | 3.3.4 | Generates `mvnw` | Apache-2.0 | - | Step 2.1 |
| maven-enforcer-plugin | 3.5.0 (Boot-managed) | Java 21, Maven >= 3.9, no H2/HSQLDB/Derby, pinned plugin versions | Apache-2.0 | - | Step 2.1 |
| maven-site-plugin | 3.22.0 | Pinned only to satisfy requirePluginVersions (not used) | Apache-2.0 | - | Step 2.1 |
| spotless-maven-plugin | 3.11.0 | Format check in `verify` (ADR-025); 3.12.0 too new | Apache-2.0 | Checkstyle | Step 2.1 |
| google-java-format | 1.37.0 | Java formatter used by Spotless | Apache-2.0 | palantir-java-format; 2.0.0 (new major, 2026-10-30) | Step 2.1 |

## Both branches - tools

| Name | Version | Purpose | Licence | Alternatives | Added |
|---|---|---|---|---|---|
| gitleaks | 8.30.1 (released 2026-03-12), SHA-256 pinned in `scripts/install-gitleaks.sh` | Secret scanning, pre-commit hook (ADR-026) | MIT | trufflehog, detect-secrets | Step 2.1 |
