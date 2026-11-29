// Offscreen document (Step 2.2): an invisible page that lives longer than the service
// worker and can start Web Workers (ADR-005). Later it will hold the Kite WebSocket.
import {
  addHop,
  OffscreenPingRequest,
  type OffscreenReady,
  PING_VERSION,
  PingReply,
  type WorkerPingRequest,
} from '@ocl/shared';
import { isFromServiceWorker } from '../shared/sender';
import { withTimeout } from '../shared/withTimeout';

const WORKER_TIMEOUT_MS = 2000;
const worker = new Worker(new URL('../workers/ping.worker.ts', import.meta.url), {
  type: 'module',
});

function askWorker(request: WorkerPingRequest): Promise<unknown> {
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent<unknown>): void => {
      worker.removeEventListener('message', onMessage);
      resolve(event.data);
    };
    worker.addEventListener('message', onMessage);
    worker.postMessage(request);
  });
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const parsed = OffscreenPingRequest.safeParse(message);
  if (!parsed.success) return false;
  if (!isFromServiceWorker(sender)) return false;
  const request: WorkerPingRequest = {
    v: PING_VERSION,
    type: 'ping.worker',
    id: parsed.data.id,
    hops: addHop(parsed.data.hops, 'offscreen', Date.now()),
  };
  withTimeout(askWorker(request), WORKER_TIMEOUT_MS, 'worker ping')
    .then((raw) => {
      sendResponse(PingReply.parse(raw));
    })
    .catch((error: unknown) => {
      sendResponse({
        v: PING_VERSION,
        ok: false,
        id: parsed.data.id,
        error: {
          code: 'WORKER_FAILED',
          message: error instanceof Error ? error.message.slice(0, 300) : 'unknown',
        },
      } satisfies PingReply);
    });
  return true;
});

// Ready handshake: tell the service worker the listener above is registered.
const ready: OffscreenReady = { v: PING_VERSION, type: 'offscreen.ready' };
void chrome.runtime.sendMessage(ready);
