# Architecture Decision Records

One ADR per significant decision. Number sequentially (ADR-001, ADR-002, ...).
Never edit an Accepted ADR; supersede it with a new one and link both.

Status values: Proposed | Accepted | Rejected | Superseded by ADR-NNN

---

## ADR template

```markdown
## ADR-NNN: <short title>

- **Date:** YYYY-MM-DD
- **Status:** Proposed | Accepted | Rejected | Superseded by ADR-NNN

### Context
What problem are we solving? What constraints apply (CLAUDE.md rules,
external facts, owner requirements)? Link EXTERNAL_FACTS rows if relevant.

### Options
1. **Option A** - description. Pros: ... Cons: ...
2. **Option B** - description. Pros: ... Cons: ...

### Decision
Which option was chosen and why.

### Consequences
What becomes easier, what becomes harder, follow-up work, risks.
```

---

## Records

## ADR-001: Kite api_secret is held in the browser, encrypted, per user

- **Date:** 2026-11-28
- **Status:** Accepted (owner)

### Context
CLAUDE.md A1 requires the Kite api_key, api_secret and access_token to exist
only in the user's browser. The token exchange needs a checksum
SHA-256(api_key + request_token + api_secret) (EXTERNAL_FACTS, section A).
Zerodha's User page warns: "Never expose your api_secret by embedding it in a
mobile app or a client side application."

### Options
1. **Each user's own secret, encrypted in their own browser** (vault per KITE-02;
   AES-GCM, PBKDF2-SHA-256). Pros: keeps A1; no shared secret is ever
   distributed; nothing reaches our backend. Cons: literally a client-side
   secret, against Zerodha's general warning.
2. **Token exchange on our backend.** Pros: matches Zerodha's guidance.
   Cons: violates A1 (backend would see secret and token). Not allowed.
3. **Local helper process on the user's machine.** Pros: secret outside the
   browser. Cons: extra install, same trust model as option 1, more complexity.

### Decision
Option 1. Rationale: the warning targets a developer shipping its own secret
to many users; here every user brings their own Kite app, and the secret never
leaves that user's machine unencrypted.

### Consequences
- Vault design (KITE-02) and redaction tests (OPS-01) are security-critical.
- The setup wizard (KITE-01) must explain that the secret stays only on this
  device and why.
- Follow-up: ask Zerodha (kite.trade forum) to confirm this use is acceptable;
  record the answer in EXTERNAL_FACTS.md. If Zerodha objects, revisit.
- Related open item: the same question for the user's Gemini API key (Google
  also warns against client-side keys) - decided in ADR-002.

## ADR-002: User's Gemini API key is held in the browser, encrypted, per user

- **Date:** 2026-11-28
- **Status:** Accepted (owner)

### Context
CLAUDE.md A1 keeps the Gemini API key only in the browser. Google's API-key
page says never to expose API keys on the client side (EXTERNAL_FACTS, section C).

### Options
1. User's own key, encrypted in the same local vault as ADR-001.
2. Call Gemini through our backend - violates A1. Not allowed.

### Decision
Option 1, same reasoning as ADR-001: each user brings their own key; it never
leaves their machine unencrypted; we never hold anyone's key.

### Consequences
- AI-01 stores the key in the KITE-02 vault; redaction tests cover it.
- Settings must tell the user to restrict the key in Google AI Studio / Cloud
  console where possible, and to use a key created only for this tool.
- Usage caps (AI-07) protect the user's quota if the key leaks.

## ADR-003: Backend account is optional

- **Date:** 2026-11-28
- **Status:** Accepted (owner delegated the choice to the agent; owner may revisit)

### Context
U-4: must a user create a backend account to use Kite, market data and analytics?
Under A1 all of those run entirely in the browser; the backend holds only
account and user-owned data.

### Options
1. **Account required** before any feature. Pros: one user model; easier future
   paid tier. Cons: extra friction; we collect personal data (email) that the
   core features do not need; DPDP data-minimisation cost; product unusable if
   the backend is down.
2. **Account optional** - all core features work without one; an account adds
   sync, backup across browsers and (opt-in) journal sync. Pros: lowest friction,
   least personal data, works offline from our backend, matches A1. Cons: two
   user types to support; a future paid tier would need sign-in at that point.

### Decision
Option 2.

### Consequences
- Onboarding (UI-07): account step is optional and skippable.
- Disclaimer acceptance for Visitors is stored locally; consent records (ACC-17)
  apply when an account is created.
- Every UI state must work signed-out; account features show "sign in to sync".
- A future paid tier would add a sign-in requirement only for paid features
  (separate ADR then).

## ADR-004: Paper-trade journal may sync to the user's account (opt-in)

- **Date:** 2026-11-28
- **Status:** Superseded by ADR-006 (owner kept CLAUDE.md A1 unchanged)

### Context
U-5: journal entries (ADV-04) contain prices. CLAUDE.md A1 says ALL market data
stays in the browser. The owner wants users to be able to store their journal
in their account if they choose.

### Options
1. Local only (previous default).
2. **Opt-in sync of user-authored journal entries**, stored per user account.

### Decision
Option 2, with limits:
- Off by default; user turns it on per account (consent recorded, ACC-17 style).
- Only fields the user saved in an entry (instrument, side, qty, entry/exit
  price, time, notes). No live quotes, chains, OI or snapshots are ever sent.
- Stored per user; included in export (ACC-16) and deleted with the account (ACC-15).
- Turning sync off offers to delete the server copy.

### Consequences
- Conflicts with the literal text of A1. Proposed CLAUDE.md A1 addition (needs
  owner approval before any code): "Exception: paper-trade journal entries the
  user explicitly saved may be synced to their own account when the user opts
  in (ADR-004). Live quotes, chains, OI and snapshots never leave the browser."
- Backend gets a journal table and endpoints (ACC rules apply: validation,
  auth, rate limits, no market feed fields).
- Privacy policy (LEG-02) must describe it.

## ADR-005: Kite WebSocket host - offscreen document (keep CLAUDE.md F2), verify by spike

- **Date:** 2026-11-28
- **Status:** Accepted (owner delegated the choice to the agent) - pending a verification spike before Step 5.3

### Context
U-16. CLAUDE.md F2 puts the WebSocket in an offscreen document. EXTERNAL_FACTS
(section D): since Chrome 116 a WebSocket keeps the service worker alive; no
offscreen "reason" is specific to WebSockets; only one offscreen document per
extension.

### Options
1. **Service worker holds the WebSocket** (Chrome's own tutorial pattern).
   Pros: no offscreen document; no reason to justify. Cons: the worker is still
   restarted on extension update/reload and after any 30 s gap; decoding
   3000-instrument full-mode ticks on the same thread as all event handling;
   and analytics must run in Web Workers (F2), which may not be creatable from
   an extension service worker (NOT VERIFIED).
2. **Offscreen document holds the WebSocket and the analytics Web Workers**,
   created with reason WORKERS (a genuine reason, because analytics run in
   workers) and a clear justification. Pros: keeps F2 unchanged; one long-lived
   page for socket + workers; service worker stays thin. Cons: must keep the
   offscreen document alive and re-create it if closed; reason must be honest
   for Web Store review.

### Decision
Option 2 (no CLAUDE.md change). Before Step 5.3, a small spike must confirm:
(a) WORKERS reason is accepted and the document is not closed while ticking;
(b) whether Web Workers can be created from the service worker (if yes, re-check
this ADR). Fallback: option 1 with a 20 s keepalive and minimum Chrome 116.

### Consequences
- Manifest needs the `offscreen` permission (justify in PERMISSIONS_JUSTIFICATION.md).
- Service worker re-creates the offscreen document on wake if missing.
- Spike results recorded in EXTERNAL_FACTS.md.

## ADR-006: Paper-trade journal stays local only (supersedes ADR-004)

- **Date:** 2026-11-28
- **Status:** Accepted (owner)

### Context
ADR-004 allowed opt-in journal sync, which needed an exception to CLAUDE.md A1
("ALL market data exist ONLY in the user's browser"). The owner chose to keep
A1 unchanged (U-17).

### Options
1. Amend A1 and keep ADR-004.
2. Keep A1; journal stays in the browser.

### Decision
Option 2. Journal entries (ADV-04) are stored only in the browser (IndexedDB).
No journal table or endpoints on the backend.

### Consequences
- ADV-04 / ADV-05: no journal sync; journal is not part of backend export or
  deletion. Local export/import file remains possible (stays on the user's device).
- Backend stays free of any price data, which keeps the data-vending position
  simpler (COMPLIANCE_ANALYSIS section 3).
- Users moving to another browser must export/import the journal themselves.

## ADR-007: Backend JWT access tokens use asymmetric signing (ES256)

- **Date:** 2026-11-28
- **Status:** Accepted (owner)

### Context
T-AUTH-05: a leaked signing key lets an attacker mint tokens for any user.
CLAUDE.md B4 allows spring-security-oauth2-resource-server (Nimbus) or jjwt per ADR.

### Options
1. Asymmetric (ES256): private key only in the backend's token issuer; verification uses the public key.
2. Symmetric HMAC (HS256): one shared secret signs and verifies.

### Decision
Option 1, ES256. Key pair from the environment/secret store, never in the repo;
`kid` header for rotation; algorithm allow-list (only ES256) on verification.
Library choice (Nimbus via resource server vs jjwt) is decided in the backend
auth step under W8.

### Consequences
- Key rotation procedure documented in the auth step.
- Tests: tokens signed with another key, `alg=none`, HS256 and expired tokens are rejected.

## ADR-008: No kite.zerodha.com content script in the first release

- **Date:** 2026-11-28
- **Status:** Accepted (owner)

### Context
ADV-08 (Kite-page helpers) needs host permission on kite.zerodha.com, breaks
when Kite changes its page, and carries Critical/High threats T-CS-01..05 and
extra Web Store review risk.

### Options
1. Include in first release (optional permission).
2. Skip in first release; may return later as an opt-in feature.
3. Drop from scope.

### Decision
Option 2.

### Consequences
- First-release manifest has no content scripts and no host permission on kite.zerodha.com.
- Threats T-CS-01..05 do not apply to the first release; re-assess if ADV-08 returns.
- U-7 is half answered: ADV-08 deferred; ADV-07 (news sentiment) still open.
