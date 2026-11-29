# extension/ - Chrome MV3 extension

React 18 + Vite 8 + CRXJS (ADR-011), TypeScript strict. Permissions and CSP:
[docs/PERMISSIONS_JUSTIFICATION.md](../docs/PERMISSIONS_JUSTIFICATION.md).

## Commands (run from `extension/`, after `pnpm install` at the repo root)

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server with hot reload. Load `extension/dist-dev` as an unpacked extension once; edits to pages and the service worker reload automatically. Keep the dev server running. |
| `pnpm build` | Production build into `extension/dist`. |
| `pnpm scan` | Bundle scan of `dist` - fails on mock markers, `localhost`, `eval`, `chrome.storage.sync`, order endpoints, source maps. |
| `pnpm test:e2e` | Playwright: loads `dist` into Chromium and checks the ping round trip and zero console errors in every context. Run `pnpm build` first. |
| `pnpm typecheck` | Type-checks config, app, worker and e2e code (four tsconfigs). |

Build flags: `OCL_KITE_CONTENT_SCRIPT=1` adds the (empty) kite.zerodha.com content
script and its host permission (off by default, ADR-008). `OCL_OMIT_KEY=1` drops the
manifest `key` (only for a Chrome Web Store upload).

## Load unpacked

1. `pnpm build` (or `pnpm dev` and use `dist-dev`).
2. Open `chrome://extensions`, switch on **Developer mode**.
3. **Load unpacked** -> choose `extension/dist`.
4. The ID shown must be `meifdjhfogjajeieamkoadpeigcaglpp`.
5. Click the toolbar icon -> **Open app** -> the side panel shows "Round-trip: ok".

## The extension's parts, in plain language

An extension is not one program. Chrome runs several separate parts of it, each in
its own sandbox, and they can only talk by sending messages - like separate
services that call each other over a message queue, not by sharing variables.

| Part | File | Plain explanation | Spring analogy | Lives how long | What it will do |
|---|---|---|---|---|---|
| **Service worker** (background) | `src/background/service-worker.ts` | The extension's switchboard. No window. Chrome starts it when a message or event arrives and stops it after ~30 s of quiet, losing anything kept in memory. | A stateless `@Service` that the container may destroy and re-create at any time - state must live in storage, not in fields. | Seconds to minutes | Routes messages, holds the Kite and backend clients, decrypts secrets on demand, wakes on alarms. |
| **Side panel** | `src/sidepanel/` (React) | The main app window docked next to the web page. | The web UI (Thymeleaf/SPA) of the app. | While the panel is open | Dashboard, chain table, AI, account screens. |
| **Popup** | `src/popup/` (React) | The small window under the toolbar icon. | A status endpoint with a "go to app" link. | While it is open (closes on blur) | Connection/market status, "Open app". |
| **Options page** | `src/options/` (React) | A full browser tab for settings. | An admin/settings page. | While the tab is open | Settings (FRONTEND_DESIGN 3.10). |
| **Offscreen document** | `src/offscreen/` | An invisible page the service worker creates. It lives much longer than the service worker and can start Web Workers. Only one may exist. | A long-running background `@Component` (e.g. a message listener) that holds connections. | Until closed | Holds the Kite WebSocket and starts the analytics workers (ADR-005). |
| **Web Worker** | `src/workers/ping.worker.ts` | A background thread started by the offscreen page. Heavy number-crunching runs here so pages never freeze. No `chrome.*` APIs. | A thread-pool worker (`@Async` executor) doing CPU work. | As long as the offscreen page | Decode binary ticks, compute analytics. |
| **Content script** | `src/content/kite.ts` (empty, off) | Code that Chrome would inject into kite.zerodha.com pages. | A filter injected into someone else's app - risky, so it is switched off. | - | Nothing in the first release (ADR-008). |

The Step 2.2 "ping" shows the message path working end to end:
side panel -> service worker -> (creates) offscreen document -> Web Worker -> back,
every message checked with a zod schema and a sender check, each hop time-stamped
and shown in the side panel.
