// Market-data bus messages (Phase 5). Step 5.1: instruments loader.
//
// Pages ask the service worker for the loader status and to start a load. The service worker
// hands each exchange to the offscreen document, which runs it in a Web Worker (fetch -> streaming
// CSV parse -> IndexedDB) and reports progress back. Pages learn about progress from the
// storage.session 'instruments.status' change event and re-read the status.
import { z } from 'zod';
import { defineMessage, defineRegistry } from '../bus/contract';
import { AppErrorCode } from '../errors/appError';

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Exchange = z.string().regex(/^[A-Z]{2,6}$/);

export const InstrumentsLoaderState = z.enum([
  'IDLE', // nothing loaded yet and nothing running
  'NEEDS_KITE', // a load is due but Kite is not connected ("connect Kite first")
  'RUNNING',
  'DONE', // today's list is active
  'FAILED', // last attempt failed; a retry is scheduled (resumes the remaining exchanges)
]);
export type InstrumentsLoaderState = z.infer<typeof InstrumentsLoaderState>;

export const ExchangeProgress = z.strictObject({
  exchange: Exchange,
  state: z.enum(['PENDING', 'RUNNING', 'DONE', 'FAILED']),
  rows: z.int().nonnegative(),
  badRows: z.int().nonnegative(),
  bytes: z.int().nonnegative(),
  /** From Content-Length when Kite sends it, else null. */
  totalBytes: z.int().nonnegative().nullable(),
});
export type ExchangeProgress = z.infer<typeof ExchangeProgress>;

export const InstrumentsStatus = z.strictObject({
  state: InstrumentsLoaderState,
  /** Trading date of the list the chain builder reads, or null. */
  activeDate: IsoDate.nullable(),
  /** Date being loaded / last attempted. */
  targetDate: IsoDate.nullable(),
  exchanges: z.array(ExchangeProgress).max(10),
  /** Reason of the last failure (AppError code), else null. */
  error: AppErrorCode.nullable(),
  /** When the next automatic attempt is scheduled (epoch ms), else null. */
  nextAttemptAt: z.int().nonnegative().nullable(),
  updatedAt: z.int().nonnegative(),
});
export type InstrumentsStatus = z.infer<typeof InstrumentsStatus>;

/** Why rows were skipped: field name or rule, never the row content. */
export const SkipReasons = z.record(z.string().max(40), z.int().nonnegative());

export const InstrumentsJob = z.strictObject({
  jobId: z.uuid(),
  tradingDate: IsoDate,
  exchange: Exchange,
  /** Full URL of GET /instruments/{exchange}. */
  url: z.url(),
  apiKey: z.string().min(1).max(256),
  accessToken: z.string().min(10).max(512),
  version: z.literal('3'),
  timeoutMs: z.int().min(1000).max(600_000),
  maxDownloadBytes: z.int().positive(),
  maxCsvBytes: z.int().positive(),
  batchRows: z.int().min(1).max(20_000),
  columns: z.array(z.string().min(1).max(40)).min(1).max(40),
});
export type InstrumentsJob = z.infer<typeof InstrumentsJob>;

export const InstrumentsJobResult = z.strictObject({
  rows: z.int().nonnegative(),
  badRows: z.int().nonnegative(),
  skipped: SkipReasons,
  bytes: z.int().nonnegative(),
  /** true when parsing ran in a WorkerGlobalScope (proof for the main-thread rule, F2). */
  offMainThread: z.boolean(),
});
export type InstrumentsJobResult = z.infer<typeof InstrumentsJobResult>;

export const InstrumentsProgressEvent = z.strictObject({
  jobId: z.uuid(),
  exchange: Exchange,
  rows: z.int().nonnegative(),
  badRows: z.int().nonnegative(),
  bytes: z.int().nonnegative(),
  totalBytes: z.int().nonnegative().nullable(),
});

export const marketMessages = defineRegistry({
  'market.instruments.status': defineMessage({
    type: 'market.instruments.status',
    payload: z.strictObject({}),
    response: InstrumentsStatus,
    from: ['SIDE_PANEL', 'POPUP', 'OPTIONS'],
    to: 'SERVICE_WORKER',
    timeoutMs: 5_000,
    sensitive: false,
  }),
  // Starts (or resumes) a load in the background; answers at once with the new status.
  'market.instruments.load': defineMessage({
    type: 'market.instruments.load',
    payload: z.strictObject({ force: z.boolean().optional() }),
    response: InstrumentsStatus,
    from: ['SIDE_PANEL', 'OPTIONS'],
    to: 'SERVICE_WORKER',
    timeoutMs: 10_000,
    sensitive: false,
  }),
  // SW -> offscreen: one exchange. Carries the access token (sensitive): same trust as
  // storage.session (SECURITY_REVIEW_KITE K-10); never logged.
  'offscreen.instruments.run': defineMessage({
    type: 'offscreen.instruments.run',
    payload: InstrumentsJob,
    response: InstrumentsJobResult,
    from: ['SERVICE_WORKER'],
    to: 'OFFSCREEN',
    timeoutMs: 600_000,
    sensitive: true,
  }),
  // offscreen -> SW progress (throttled by the offscreen document).
  'market.instruments.progress': defineMessage({
    type: 'market.instruments.progress',
    payload: InstrumentsProgressEvent,
    response: z.strictObject({}),
    from: ['OFFSCREEN'],
    to: 'SERVICE_WORKER',
    timeoutMs: 5_000,
    sensitive: false,
  }),
});
export type MarketMessages = typeof marketMessages;
