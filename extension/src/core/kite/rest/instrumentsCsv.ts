// Instruments dump CSV -> typed rows (Step 4.4; EF-A "Instruments dump" / "Instruments CSV
// columns"). Pure and DOM-free so it can run in a Web Worker (MKT-01 moves it there in Phase 5).
// - The header must equal the configured column list exactly, else KITE_DATA_FORMAT_CHANGED (the
//   caller keeps the previous day's list, MKT-01).
// - A row that does not validate is counted and skipped - one bad row never fails the dump.
// - RFC 4180 quoting (names may contain commas or quotes).
import { AppError } from '@ocl/shared';
import { z } from 'zod';

// Review K-6: strict decimal text -> number. z.coerce would turn '' into 0 and accept '0x10'.
const DECIMAL = /^-?\d+(\.\d+)?$/;
const INTEGER = /^\d+$/;
const num = z.string().regex(DECIMAL).transform(Number);
const int = z.string().regex(INTEGER).transform(Number);
export const InstrumentRow = z.object({
  instrumentToken: int.refine((n) => n > 0),
  exchangeToken: int,
  tradingsymbol: z.string().min(1).max(64),
  name: z.string().max(200),
  lastPrice: num,
  /** yyyy-mm-dd, or null for instruments without expiry. */
  expiry: z.union([z.literal('').transform(() => null), z.iso.date()]),
  strike: num.refine((n) => n >= 0),
  tickSize: num.refine((n) => n >= 0),
  lotSize: int,
  instrumentType: z.string().min(1).max(16),
  segment: z.string().min(1).max(32),
  exchange: z.string().min(1).max(16),
});
export type InstrumentRow = z.output<typeof InstrumentRow>;

export interface InstrumentsParseResult {
  rows: InstrumentRow[];
  badRows: number;
}

/** Splits CSV text into records (handles quoted fields, "" escapes, CRLF/LF, trailing newline). */
export function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      record.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      record.push(field);
      field = '';
      if (!(record.length === 1 && record[0] === '')) records.push(record);
      record = [];
    } else field += c;
  }
  if (quoted) {
    // Review K-6: an unterminated quote would swallow the rest of the dump into one field.
    throw new AppError('KITE_RESPONSE_INVALID', {
      safeDetails: { reason: 'csv-unterminated-quote' },
    });
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
}

export function parseInstrumentsCsv(
  text: string,
  columns: readonly string[],
): InstrumentsParseResult {
  const records = parseCsv(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  const header = records[0];
  if (header?.length !== columns.length || header.some((h, i) => h.trim() !== columns[i])) {
    throw new AppError('KITE_DATA_FORMAT_CHANGED', {
      safeDetails: {
        expected: columns.join(',').slice(0, 300),
        got: (header ?? []).join(',').slice(0, 300),
      },
    });
  }
  const at = new Map(header.map((h, i) => [h.trim(), i]));
  const col = (f: string[], name: string): string | undefined => {
    const i = at.get(name);
    return i === undefined ? undefined : f[i];
  };
  const rows: InstrumentRow[] = [];
  let badRows = 0;
  for (let r = 1; r < records.length; r++) {
    const f = records[r] ?? [];
    if (f.length !== columns.length) {
      badRows++;
      continue;
    }
    const parsed = InstrumentRow.safeParse({
      instrumentToken: col(f, 'instrument_token'),
      exchangeToken: col(f, 'exchange_token'),
      tradingsymbol: col(f, 'tradingsymbol'),
      name: col(f, 'name'),
      lastPrice: col(f, 'last_price'),
      expiry: col(f, 'expiry'),
      strike: col(f, 'strike'),
      tickSize: col(f, 'tick_size'),
      lotSize: col(f, 'lot_size'),
      instrumentType: col(f, 'instrument_type'),
      segment: col(f, 'segment'),
      exchange: col(f, 'exchange'),
    });
    if (parsed.success) rows.push(parsed.data);
    else badRows++;
  }
  return { rows, badRows };
}
