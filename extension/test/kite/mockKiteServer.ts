// A local MOCK of the two Kite Connect endpoints used in Step 4.2 (CLAUDE.md: never call real Kite).
// Behaviour follows the verified facts (EF-A; pykiteconnect 2f67c46): form POST /session/token with
// a SHA-256 checksum, GET /user/profile with "Authorization: token key:access", X-Kite-Version: 3,
// {status, data} / {status:"error", message, error_type} envelopes.
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export const __TEST_ONLY__ = 'OCL_TEST_ONLY_7f3c';

export interface SeenRequest {
  method: string;
  path: string;
  headers: IncomingMessage['headers'];
  body: string;
}

export interface MockKite {
  baseUrl: string;
  seen: SeenRequest[];
  /** request_tokens the "login" handed out (single use). */
  issueRequestToken(): string;
  close(): Promise<void>;
}

export const MOCK_USER_ID = 'AB1234';
export const MOCK_ACCESS_TOKEN = 'mockaccesstoken0123456789abcdef';

export async function startMockKite(apiKey: string, apiSecret: string): Promise<MockKite> {
  const seen: SeenRequest[] = [];
  const openTokens = new Set<string>();
  let counter = 0;
  const server: Server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      const path = new URL(req.url ?? '/', 'http://x').pathname;
      seen.push({ method: req.method ?? '', path, headers: req.headers, body });
      const send = (status: number, payload: unknown): void => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
      };
      const error = (status: number, type: string, message: string): void => {
        send(status, { status: 'error', message, data: null, error_type: type });
      };
      if (req.headers['x-kite-version'] !== '3') {
        error(400, 'InputException', 'Missing X-Kite-Version');
        return;
      }
      if (req.method === 'POST' && path === '/session/token') {
        if (!String(req.headers['content-type']).startsWith('application/x-www-form-urlencoded')) {
          error(400, 'InputException', 'Expected a form');
          return;
        }
        const form = new URLSearchParams(body);
        const key = form.get('api_key') ?? '';
        const token = form.get('request_token') ?? '';
        const checksum = form.get('checksum') ?? '';
        if (key !== apiKey || !openTokens.has(token)) {
          error(403, 'TokenException', 'Token is invalid or has expired.');
          return;
        }
        openTokens.delete(token); // single use
        const expected = createHash('sha256')
          .update(key + token + apiSecret)
          .digest('hex');
        if (checksum !== expected) {
          error(403, 'TokenException', 'Invalid `checksum`.');
          return;
        }
        send(200, {
          status: 'success',
          data: {
            user_id: MOCK_USER_ID,
            user_name: 'Asha Example',
            user_shortname: 'Asha',
            email: 'asha@example.test',
            broker: 'ZERODHA',
            access_token: MOCK_ACCESS_TOKEN,
            public_token: 'mockpublictoken',
            enctoken: 'mockenctoken-must-never-be-stored',
            refresh_token: '',
            login_time: '2026-11-29 10:00:00',
          },
        });
        return;
      }
      if (req.method === 'GET' && path === '/user/profile') {
        if (req.headers.authorization !== `token ${apiKey}:${MOCK_ACCESS_TOKEN}`) {
          error(403, 'TokenException', 'Incorrect `api_key` or `access_token`.');
          return;
        }
        send(200, {
          status: 'success',
          data: { user_id: MOCK_USER_ID, user_name: 'Asha Example', email: 'asha@example.test' },
        });
        return;
      }
      error(404, 'GeneralException', 'Route not found');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${String(port)}`,
    seen,
    issueRequestToken() {
      counter++;
      const token = `mockrequesttoken${String(counter).padStart(8, '0')}`;
      openTokens.add(token);
      return token;
    },
    close: () =>
      new Promise<void>((resolve) =>
        server.close(() => {
          resolve();
        }),
      ),
  };
}
