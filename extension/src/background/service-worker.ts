// Background service worker (Step 2.2). Short-lived: Chrome stops it when idle,
// so it keeps no state in memory that matters (CLAUDE.md F2).
import {
  addHop,
  type OffscreenPingRequest,
  OffscreenReady,
  PING_VERSION,
  PingReply,
  PingRequest,
} from '@ocl/shared';
import { accountMessages, createLogger, kiteMessages } from '@ocl/shared';
import { createAccountHandlers, createApiClient, createTokenStore } from '../core/api';
import { chromeRuntime, createBusServer } from '../core/bus';
import { KITE_CONFIG } from '../config/kiteConfig';
import { createKiteClient } from '../core/kite/kiteClient';
import { createKiteLoginService } from '../core/kite/kiteLogin';
import { createKiteSetupHandlers } from '../core/kite/kiteSetupHandlers';
import { chromeStorageAreas, createTypedStorage } from '../core/storage/chromeStorage';
import { DEFAULT_VAULT_CONFIG } from '../core/vault/config';
import { createVaultService } from '../core/vault/vault';
import { isFromPage } from '../shared/sender';
import { withTimeout } from '../shared/withTimeout';

const OFFSCREEN_PATH = 'src/offscreen/index.html';
const SIDEPANEL_PAGE = '/src/sidepanel/index.html';
const OFFSCREEN_PAGE = '/src/offscreen/index.html';
const OFFSCREEN_READY_TIMEOUT_MS = 5000;
const OFFSCREEN_TIMEOUT_MS = 3000;

let creatingOffscreen: Promise<void> | null = null;
let resolveOffscreenReady: (() => void) | null = null;

/** Resolves when the offscreen page reports that its listener is registered (ready handshake). */
function waitForOffscreenReady(): Promise<void> {
  return withTimeout(
    new Promise<void>((resolve) => {
      resolveOffscreenReady = resolve;
    }),
    OFFSCREEN_READY_TIMEOUT_MS,
    'offscreen ready',
  );
}

/** Creates the single offscreen document if it does not exist yet (ADR-005, reason WORKERS). */
async function ensureOffscreen(): Promise<void> {
  // Step 2.7 review: a creation already in progress must be awaited BEFORE asking getContexts,
  // which may already list the document while its listener is not registered yet.
  if (creatingOffscreen !== null) {
    await creatingOffscreen;
    return;
  }
  const url = chrome.runtime.getURL(OFFSCREEN_PATH);
  const existing = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [url],
  });
  if (existing.length > 0) return;
  creatingOffscreen ??= Promise.all([
    waitForOffscreenReady(),
    chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: [chrome.offscreen.Reason.WORKERS],
      justification:
        'Hosts Web Workers that decode market data and run analytics, and the Kite WebSocket.',
    }),
  ])
    .then(() => undefined)
    .finally(() => {
      creatingOffscreen = null;
    });
  await creatingOffscreen;
}

async function handlePing(request: PingRequest): Promise<PingReply> {
  await ensureOffscreen();
  const forward: OffscreenPingRequest = {
    v: PING_VERSION,
    type: 'ping.offscreen',
    target: 'offscreen',
    id: request.id,
    hops: addHop(request.hops, 'service-worker', Date.now()),
  };
  const raw: unknown = await withTimeout(
    chrome.runtime.sendMessage(forward),
    OFFSCREEN_TIMEOUT_MS,
    'offscreen ping',
  );
  return PingReply.parse(raw);
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (OffscreenReady.safeParse(message).success) {
    if (isFromPage(sender, OFFSCREEN_PAGE)) resolveOffscreenReady?.();
    return false;
  }
  const parsed = PingRequest.safeParse(message);
  if (!parsed.success) return false; // not ours (e.g. messages meant for the offscreen document)
  if (!isFromPage(sender, SIDEPANEL_PAGE)) {
    sendResponse({
      v: PING_VERSION,
      ok: false,
      id: parsed.data.id,
      error: { code: 'FORBIDDEN_SENDER', message: 'ping is only accepted from the side panel' },
    } satisfies PingReply);
    return false;
  }
  handlePing(parsed.data).then(sendResponse, (error: unknown) => {
    sendResponse({
      v: PING_VERSION,
      ok: false,
      id: parsed.data.id,
      error: {
        code: 'PING_FAILED',
        message: error instanceof Error ? error.message.slice(0, 300) : 'unknown',
      },
    } satisfies PingReply);
  });
  return true; // keep the channel open for the async reply
});

// ---------------------------------------------------------------- account (Step 3.8)
// The worker owns the backend API client and the tokens (AUTH_DESIGN 6): UI pages send typed
// account.* bus messages; tokens never leave this context.
const logger = createLogger({ scope: 'sw' });
const tokens = createTokenStore(createTypedStorage(chromeStorageAreas(), logger.child('storage')));
const api = createApiClient({
  baseUrl: __OCL_API_BASE_URL__,
  tokens,
  logger: logger.child('api'),
  onSessionEnded: () => {
    logger.info('session ended; signed out locally');
  },
});
createBusServer({
  registry: accountMessages,
  self: 'SERVICE_WORKER',
  runtime: chromeRuntime(),
  handlers: createAccountHandlers({
    api,
    tokens,
    logger: logger.child('account'),
    userAgent: navigator.userAgent,
  }),
  logger: logger.child('bus'),
});

// ---------------------------------------------------------------- Kite setup (Step 4.1)
// The vault lives here (one instance, operations serialised). The wizard's keys are sealed into it
// locally; nothing is sent over the network.
const storage = createTypedStorage(chromeStorageAreas(), logger.child('storage'));
const vault = createVaultService({
  storage,
  config: DEFAULT_VAULT_CONFIG,
  logger: logger.child('vault'),
});
createBusServer({
  registry: kiteMessages,
  self: 'SERVICE_WORKER',
  runtime: chromeRuntime(),
  handlers: createKiteSetupHandlers({
    vault,
    // Step 4.2: login + token exchange with the official Kite endpoints (KITE_CONFIG).
    login: createKiteLoginService({
      vault,
      storage,
      client: createKiteClient({ ...KITE_CONFIG.api, logger: logger.child('kite-api') }),
      config: {
        loginUrl: KITE_CONFIG.login.url,
        stateTtlSeconds: KITE_CONFIG.login.stateTtlSeconds,
        redirectUrl: chrome.identity.getRedirectURL(),
      },
      logger: logger.child('kite-login'),
    }),
    logger: logger.child('kite'),
  }),
  logger: logger.child('bus'),
});
