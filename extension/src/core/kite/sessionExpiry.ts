// Daily Kite access-token expiry (Step 4.3; KITE_INTEGRATION_DESIGN 4.2). The token expires at a
// fixed local time "the next day" (EF-A, verified: 6 AM). The time and zone come from config (A5);
// this file only does calendar arithmetic with Intl, so a zone with DST would also work.

interface ZonedParts {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (f === undefined) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function zonedParts(epochMs: number, timeZone: string): ZonedParts {
  const parts: Record<string, number> = {};
  for (const p of formatter(timeZone).formatToParts(new Date(epochMs))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    y: parts['year'] ?? 0,
    mo: parts['month'] ?? 0,
    d: parts['day'] ?? 0,
    h: parts['hour'] ?? 0,
    mi: parts['minute'] ?? 0,
    s: parts['second'] ?? 0,
  };
}

/** Zone offset (ms, local minus UTC) at the given instant. */
function offsetMs(epochMs: number, timeZone: string): number {
  const p = zonedParts(epochMs, timeZone);
  const wholeSecond = Math.floor(epochMs / 1000) * 1000;
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - wholeSecond;
}

/** Epoch ms of a local wall-clock time in `timeZone` (day may overflow; Date.UTC normalises). */
function localToEpoch(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  timeZone: string,
): number {
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  const first = asUtc - offsetMs(asUtc, timeZone);
  return asUtc - offsetMs(first, timeZone);
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/**
 * First occurrence of `hhmm` (local time in `timeZone`) strictly after `loginAt`.
 * Example (Asia/Kolkata, 06:00): login 10:00 IST -> 06:00 IST next day; login 05:30 IST -> 06:00
 * IST the same day; login exactly 06:00 IST -> 06:00 IST next day.
 */
export function nextDailyExpiry(loginAt: number, hhmm: string, timeZone: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (match === null) throw new Error(`Invalid local time: ${hhmm}`);
  const h = Number(match[1]);
  const mi = Number(match[2]);
  const p = zonedParts(loginAt, timeZone);
  const sameDay = localToEpoch(p.y, p.mo, p.d, h, mi, timeZone);
  return sameDay > loginAt ? sameDay : localToEpoch(p.y, p.mo, p.d + 1, h, mi, timeZone);
}
