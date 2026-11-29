// Kite setup bus messages (Step 4.1). The vault lives in the service worker; the wizard sends the
// keys and passphrase once, the worker encrypts them into the vault. Nothing leaves the browser.
import { z } from 'zod';
import { defineMessage, defineRegistry } from '../bus/contract';

/**
 * Kite API key / secret format check only (KITE_INTEGRATION_DESIGN 1.4 [TA]): exact formats are not
 * documented, so: trimmed, printable ASCII without spaces, 6-128 characters.
 */
export const KITE_CREDENTIAL_PATTERN = /^[\x21-\x7e]{6,128}$/;
export const KiteApiKey = z
  .string()
  .trim()
  .min(1, 'Enter the API key.')
  .regex(
    KITE_CREDENTIAL_PATTERN,
    'This does not look like an API key (6-128 characters, no spaces).',
  );
export const KiteApiSecret = z
  .string()
  .trim()
  .min(1, 'Enter the API secret.')
  .regex(
    KITE_CREDENTIAL_PATTERN,
    'This does not look like an API secret (6-128 characters, no spaces).',
  );

export const VaultStatusResponse = z.strictObject({ exists: z.boolean(), unlocked: z.boolean() });
export type VaultStatusResponse = z.infer<typeof VaultStatusResponse>;

export const KiteSaveCredentials = z.strictObject({
  apiKey: KiteApiKey,
  apiSecret: KiteApiSecret,
  passphrase: z.string().min(1).max(1024),
});

export const KiteConnection = z.strictObject({
  connected: z.boolean(),
  userIdMasked: z.string().max(32).nullable(),
  shortName: z.string().max(100).nullable(),
});
export type KiteConnection = z.infer<typeof KiteConnection>;

export const kiteMessages = defineRegistry({
  'vault.status': defineMessage({
    type: 'vault.status',
    payload: z.strictObject({}),
    response: VaultStatusResponse,
    from: ['SIDE_PANEL', 'POPUP', 'OPTIONS'],
    to: 'SERVICE_WORKER',
    timeoutMs: 5_000,
    sensitive: false,
  }),
  // PBKDF2 600k derivation runs in the worker: allow time on slow devices.
  'kite.saveCredentials': defineMessage({
    type: 'kite.saveCredentials',
    payload: KiteSaveCredentials,
    response: z.strictObject({ saved: z.literal(true) }),
    from: ['SIDE_PANEL'],
    to: 'SERVICE_WORKER',
    timeoutMs: 60_000,
    sensitive: true,
  }),
  // Step 4.2: unlock (if locked), prepare the login URL, complete the exchange, status.
  'vault.unlock': defineMessage({
    type: 'vault.unlock',
    payload: z.strictObject({ passphrase: z.string().min(1).max(1024) }),
    response: z.strictObject({}),
    from: ['SIDE_PANEL'],
    to: 'SERVICE_WORKER',
    timeoutMs: 60_000,
    sensitive: true,
  }),
  'kite.login.prepare': defineMessage({
    type: 'kite.login.prepare',
    payload: z.strictObject({}),
    // The URL contains the api_key (an identifier, not the secret) and the one-time state.
    response: z.strictObject({ loginUrl: z.url({ protocol: /^https$/ }) }),
    from: ['SIDE_PANEL'],
    to: 'SERVICE_WORKER',
    timeoutMs: 10_000,
    sensitive: true,
  }),
  'kite.login.complete': defineMessage({
    type: 'kite.login.complete',
    // The redirect URL carries the request_token: sensitive, never logged.
    payload: z.strictObject({ finalUrl: z.string().min(1).max(4096) }),
    response: KiteConnection,
    from: ['SIDE_PANEL'],
    to: 'SERVICE_WORKER',
    timeoutMs: 30_000,
    sensitive: true,
  }),
  'kite.status': defineMessage({
    type: 'kite.status',
    payload: z.strictObject({}),
    response: KiteConnection,
    from: ['SIDE_PANEL', 'POPUP', 'OPTIONS'],
    to: 'SERVICE_WORKER',
    timeoutMs: 5_000,
    sensitive: false,
  }),
});
export type KiteMessages = typeof kiteMessages;
