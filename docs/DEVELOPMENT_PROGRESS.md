# Development Progress

Single source of truth for step status. Read before every step, update after
(CLAUDE.md rule W3). Last updated: 2026-11-28 (Step 0.4).

## Completed steps

| Step | Title | Status | Date | Notes |
|---|---|---|---|---|
| 0.1 | Repository discovery and progress tracker | Partially Completed | 2026-11-28 | Docs created. Gap: Phases 0-14 step list not available (see Blockers B-1). Not committed yet. |
| 0.2 | Re-verify and extend external facts | Completed | 2026-11-28 | EXTERNAL_FACTS.md rebuilt: sections A-E. Kite + NSE rows from owner-pasted official pages; rest from web search (marked by strength). Every item has a row or NOT VERIFIED + question. Done out of order (after 0.3) because of B-3. |
| 0.3 | Requirement analysis and traceability matrix | Completed | 2026-11-28 | docs/REQUIREMENT_ANALYSIS.md: 77 requirements in 9 groups, matrix, 12 proposed extras. Benchmark comparison pending Part A (B-2). Not committed yet. |
| 0.4 | Security and compliance analysis | Completed | 2026-11-28 | SECURITY_ANALYSIS.md (STRIDE, 74 threats, all with mitigations) + COMPLIANCE_ANALYSIS.md (7 areas). Open decisions D6, D7, U-18..U-23. Not committed yet. |

## Current step

Steps 0.1-0.4 done - waiting for owner review and next step. Nothing committed yet (owner approval needed).

## Pending steps

The full step list ("the pack") has NOT been provided to this session.
The step numbers below are the only ones referenced in material received so
far. Everything marked "unknown" must be filled from the pack - not invented.

| Phase | Steps known | Source of reference |
|---|---|---|
| 0 | 0.1, 0.2, 0.3, 0.4 known; others unknown | Step prompts |
| 1 | unknown | - |
| 2 | unknown | - |
| 3 | unknown | - |
| 4 | 4.2 (Kite login flow), 4.4 (Kite REST rate limits); others unknown | EXTERNAL_FACTS.md |
| 5 | 5.3 (Kite WebSocket); others unknown | EXTERNAL_FACTS.md |
| 6 | unknown | - |
| 7 | unknown | - |
| 8 | unknown | - |
| 9 | unknown | - |
| 10 | unknown | - |
| 11 | unknown | - |
| 12 | unknown | - |
| 13 | unknown | - |
| 14 | unknown | - |

## Requirements status

Full specification and traceability matrix: docs/REQUIREMENT_ANALYSIS.md
(77 requirements: ACC 17, KITE 8, MKT 8, ANA 7, UI 11, AI 8, ADV 8, OPS 5,
LEG 5). All Missing - no application code exists.

Architecture rules from CLAUDE.md. Classification: Confirmed requirement.
Status: Not started.

| ID | Requirement (short) | Status |
|---|---|---|
| A1 | Kite/Gemini keys, tokens and market data stay in the browser only | Not started |
| A2 | Official Kite Connect API only, user's own key | Not started |
| A3 | Never place/modify/cancel orders | Not started |
| A4 | Educational output only, no recommendations | Not started |
| A5 | No hardcoded market/business values | Not started |
| B1-B6 | Backend standards (Java 21, Spring Boot 3.x, MySQL 8, security, logging, tests) | Not started |
| F1-F7 | Extension standards (strict TS, MV3, message bus, storage, React, CSP, logging) | Not started |
| Scope | NSE/BSE optionable indices + Nifty 50 stocks with options | Not started |

## Bugs

None (no code yet).

## Blockers

| ID | Blocker | Impact | Needs |
|---|---|---|---|
| B-1 | Step roadmap (Phases 0-14 with step numbers) not provided | Pending steps list is incomplete | Owner to paste the pack's roadmap |
| B-2 | PART A (benchmark / competing product) not provided | EXTERNAL_FACTS "Competing product" row points to missing content; REQUIREMENT_ANALYSIS section 11 is not a benchmark comparison yet | Owner to paste PART A |
| B-3 | Session network policy blocks kite.trade, ai.google.dev, developer.chrome.com, sebi.gov.in, NSE archives | Facts can only come from owner-pasted pages or search snippets | Workaround in use (owner pastes pages; search allowed). Not blocking now |
| B-4 | Kite redirect to `https://<extension-id>.chromiumapp.org/` not yet tested | Phase 4 cannot be finalised | Owner agreed to test with a real Kite app |

## Decisions log

| Date | Decision | By | Reference |
|---|---|---|---|
| 2026-11-28 | Project lives in branches `frontend` and `backend` of `sskumaraloha/research-paper` because a new repository could not be created | Owner | - |
| 2026-11-28 | Same docs (`docs/*`) kept on both branches for now | Agent (assumption, needs owner confirmation) | See Unresolved U-1 |

| 2026-11-28 | Kite api_secret held per user, encrypted in the browser (ADR-001) | Owner | docs/DECISIONS.md ADR-001 |
| 2026-11-28 | Owner will test Kite redirect acceptance of chromiumapp.org | Owner | B-4 |
| 2026-11-28 | Gemini key held per user, encrypted in the browser (ADR-002) | Owner | ADR-002 |
| 2026-11-28 | Backend account optional (ADR-003) | Agent, delegated by owner | ADR-003 |
| 2026-11-28 | Paper-trade journal opt-in sync to user account (ADR-004) - later superseded by ADR-006 | Owner | ADR-004 |
| 2026-11-28 | WebSocket in offscreen document, verify by spike before 5.3 (ADR-005) | Agent, delegated by owner | ADR-005 |
| 2026-11-28 | Keep CLAUDE.md A1 unchanged; journal local only (ADR-006 supersedes ADR-004) | Owner | ADR-006 |
| 2026-11-28 | JWT signing ES256 (ADR-007) | Owner | ADR-007 |
| 2026-11-28 | No kite.zerodha.com content script in first release (ADR-008) | Owner | ADR-008 |
| 2026-11-28 | Commit and push Steps 0.1-0.4 docs to frontend and backend | Owner | - |

Formal ADRs go in docs/DECISIONS.md.

## Assumptions

| # | Assumption | Classification |
|---|---|---|
| AS-1 | `frontend` holds `extension/` + `packages/*`; `backend` holds `backend/` | Technical assumption |
| AS-2 | Both branches carry identical `docs/` until owner decides otherwise | Technical assumption |
| AS-3 | Rows in EXTERNAL_FACTS.md dated 2026-11-27 were checked by the owner; the agent has not re-verified them | Existing behavior |

## Unresolved business decisions

| ID | Question |
|---|---|
| U-1 | How should `docs/` stay in sync between `frontend` and `backend` (copy to both, or one branch owns docs)? |
| U-2 | Will the two branches ever be combined into one repository (as CLAUDE.md's layout assumes)? |
| U-3 | Node.js version to pin for the extension (not stated in CLAUDE.md). |
| U-4 | RESOLVED -> ADR-003 (account optional). |
| U-5 | RESOLVED -> ADR-006 (journal local only; ADR-004 superseded). |
| U-6 | Google sign-in and TOTP 2FA: first release or later? |
| U-7 | Are news sentiment (ADV-07) and Kite-page content scripts (ADV-08) in scope? |
| U-8 | Account deletion: hard delete or grace period; security-log retention after deletion. |
| U-9 | Email-sending provider for verification/reset mails. |
| U-10 | SEBI position on "signals"/market stance (Part F D7 - not yet provided). |
| U-11 | Backend hosting and operator. |
| U-12 | AI kill switch: may the extension fetch any remote config flag at all (privacy, A1)? |
| U-13 | RESOLVED 2026-11-28 -> ADR-001 (Kite api_secret in browser, encrypted). |
| U-14 | RESOLVED -> ADR-002. |
| U-15 | SEBI 30-day education price-data lag (circular 08-May-2026) vs a product that shows live data and calls itself educational - legal review needed (links U-10 / Part F D7). |
| U-16 | RESOLVED -> ADR-005 (offscreen, WORKERS reason; spike before Step 5.3). |
| U-17 | RESOLVED -> owner kept A1 unchanged (ADR-006). |
| D6 | (Part F) May Kite-derived numbers be sent to Google Gemini (free and/or paid tier)? See COMPLIANCE_ANALYSIS section 5. |
| D7 | (Part F) SEBI: permitted wording; RA rules, finfluencer rules, 30-day education lag. See COMPLIANCE_ANALYSIS section 7. Links U-10, U-15. |
| U-18 | RESOLVED -> ADR-007 (ES256). |
| U-19 | Where to keep the backend refresh token when the vault is locked? |
| U-20 | RESOLVED -> ADR-008 (skip in first release). U-7 still open for ADV-07. |
| U-21 | Kite Connect terms of use not yet read - third-party use, storage, transmission rules. Owner to paste. |
| U-22 | Exchange data policies for showing real-time data and derived analytics to the subscriber. |
| U-23 | DPDP Rules details: breach deadlines, children's data, grievance timelines. |

## NOT VERIFIED facts

From docs/EXTERNAL_FACTS.md (all rows checked 2026-11-27; whole table is due
for re-verification after 2026-12-27 under the 30-day rule).

Full list with questions: docs/EXTERNAL_FACTS.md, "Open questions for the owner".
Step 0.2 resolved: Kite login flow, checksum, token expiry, REST rate limits,
WebSocket URL/limits/packet layout, instruments CSV, quote limits (official pages).

| Fact | Status | Needed before |
|---|---|---|
| Kite accepts chromiumapp.org redirect | NOT VERIFIED - owner test (B-4) | Phase 4 finalised |
| Rate-limit scope (/quote/ltp, /quote/ohlc; per key or user) | NOT VERIFIED | Step 4.4 |
| WebSocket byte order; index ltp packet size | NOT VERIFIED | Step 5.3 |
| Historical max range per request | NOT VERIFIED | Historical feature |
| Instruments gzip delivery | NOT VERIFIED - test in build | MKT-01 |
| Offsite basket details | Search snippet only | UI-11 |
| NSE F&O holidays + F&O timings (15:40 close?) | NOT VERIFIED / secondary | MKT-07 |
| Nifty 50 CSV; BSE contract list | NOT VERIFIED / secondary | MKT-02 |
| Gemini price, live terms, CORS from extension | NOT VERIFIED | AI phase |
| SEBI: RA definition, 30-day lag, algo framework read-only | Secondary only - legal review | Before public release |
| Developer Credits (conflict) | NOT VERIFIED | Not used by product |
| Competing product | Refers to PART A, which is missing | Benchmark |

## Test results history

| Date | Step | Group | Command | Result |
|---|---|---|---|---|
| 2026-11-28 | 0.1 | Application tests | - | Not executed (no code exists) |
| 2026-11-28 | 0.3 | Application tests | - | Not executed (no code exists) |
| 2026-11-28 | 0.2 | Application tests | - | Not executed (no code exists) |
| 2026-11-28 | 0.4 | Application tests | - | Not executed (no code exists) |
| 2026-11-28 | 0.4 | Document completeness | awk check: every T- row has 6 cells and a non-empty mitigation | Passed: 74/74 threats have a mitigation |
| 2026-11-28 | 0.3 | Document completeness | awk field-count check over REQUIREMENT_ANALYSIS.md | Passed: 77/77 requirements have all 12 fields; matrix has 77 rows |
