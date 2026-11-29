// Minimal typed Kite Connect REST client (Step 4.2): only the token exchange and the profile check.
// The full client (rate limits, retries, all endpoints) is Step 4.4.
// Facts (EF-A, re-verified 2026-11-29 against Zerodha's pykiteconnect 2f67c46): base
// https://api.kite.trade; header X-Kite-Version: 3; POST /session/token as a form
// (api_key, request_token, checksum); GET /user/profile with "Authorization: token key:access";
// responses {status:"success", data} or {status:"error", message, error_type}.
import { AppError, type Logger } from '@ocl/shared';
import { z } from 'zod';

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface KiteClientOptions {
  baseUrl: string;
  version: '3';
  timeoutMs: number;
  logger: Logger;
  fetch?: FetchLike;
}

/** Only the fields we keep from /session/token (KITE 3.3: enctoken, public_token, email... dropped). */
export const KiteSessionData = z.object({
  access_token: z.string().min(10).max(512),
  user_id: z.string().min(1).max(32),
  user_shortname: z.string().max(100).optional(),
  login_time: z.string().max(40).optional(),
});
export type KiteSessionData = z.infer<typeof KiteSessionData>;

export const KiteProfileData = z.object({ user_id: z.string().min(1).max(32) });

const Envelope = z.discriminatedUnion('status', [
  z.object({ status: z.literal('success'), data: z.unknown() }),
  z.object({
    status: z.literal('error'),
    message: z.string().max(2000).optional(),
    error_type: z.string().max(64).optional(),
  }),
]);

export interface KiteClient {
  /** POST /session/token. Never retried: a request_token works once. */
  exchangeToken(apiKey: string, requestToken: string, checksum: string): Promise<KiteSessionData>;
  getProfile(apiKey: string, accessToken: string): Promise<z.infer<typeof KiteProfileData>>;
}

export function createKiteClient(options: KiteClientOptions): KiteClient {
  const base = options.baseUrl.replace(/\/+$/, '');
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  const { logger } = options;

  async function call<S extends z.ZodType>(
    path: string,
    init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string },
    schema: S,
  ): Promise<z.output<S>> {
    let response: Response;
    try {
      response = await doFetch(`${base}${path}`, {
        ...init,
        headers: { 'X-Kite-Version': options.version, ...init.headers },
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(options.timeoutMs),
      });
    } catch (error: unknown) {
      logger.warn('kite: request failed', { path });
      throw new AppError('KITE_UNAVAILABLE', { cause: error });
    }
    logger.debug('kite: response', { path, status: response.status });
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new AppError('KITE_UNEXPECTED', { safeDetails: { path, status: response.status } });
    }
    const envelope = Envelope.safeParse(json);
    if (!envelope.success)
      throw new AppError('KITE_UNEXPECTED', { safeDetails: { path, status: response.status } });
    if (envelope.data.status === 'error') {
      const errorType = envelope.data.error_type ?? 'GeneralException';
      // Kite's message is not passed on (user wording is ours; it may contain request details).
      logger.warn('kite: error response', { path, status: response.status, errorType });
      const code =
        errorType === 'TokenException' || errorType === 'InputException'
          ? 'KITE_TOKEN_REJECTED'
          : 'KITE_UNEXPECTED';
      throw new AppError(code, {
        safeDetails: { path, status: response.status, errorType: errorType.slice(0, 64) },
      });
    }
    const data = schema.safeParse(envelope.data.data);
    if (!data.success)
      throw new AppError('KITE_UNEXPECTED', { safeDetails: { path, status: response.status } });
    return data.data;
  }

  return {
    exchangeToken: (apiKey, requestToken, checksum) =>
      call(
        '/session/token',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            api_key: apiKey,
            request_token: requestToken,
            checksum,
          }).toString(),
        },
        KiteSessionData,
      ),
    getProfile: (apiKey, accessToken) =>
      call(
        '/user/profile',
        { method: 'GET', headers: { Authorization: `token ${apiKey}:${accessToken}` } },
        KiteProfileData,
      ),
  };
}

/** EF-A "Checksum formula": lower-case hex SHA-256 of api_key + request_token + api_secret. */
export async function kiteChecksum(
  apiKey: string,
  requestToken: string,
  apiSecret: string,
  cryptoImpl: Crypto = globalThis.crypto,
): Promise<string> {
  const digest = await cryptoImpl.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(apiKey + requestToken + apiSecret),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
