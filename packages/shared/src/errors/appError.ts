// AppError standard (Step 2.3, OPS-02). One error type for every extension context.
//
// Spring analogy: like a custom RuntimeException with an error code enum, where
// `userMessage` is what a @ControllerAdvice would put in problem+json "detail",
// `safeDetails` are the extra fields that are safe to show/log, and `cause` is the
// wrapped exception that stays inside the process (never sent over the message bus).
import { z } from 'zod';
import { redact } from '../logger/redact';

/** Default user message and retry hint for every code. Plain language, no internals. */
const CATALOGUE = {
  INTERNAL: { userMessage: 'Something went wrong inside the extension.', retryable: false },
  INVALID_MESSAGE: {
    userMessage: 'The extension received a message it could not understand.',
    retryable: false,
  },
  FORBIDDEN_SENDER: {
    userMessage: 'This part of the extension is not allowed to make that request.',
    retryable: false,
  },
  MESSAGE_TIMEOUT: {
    userMessage: 'The extension took too long to answer. Please try again.',
    retryable: true,
  },
  NO_RECEIVER: {
    userMessage: 'The extension part that handles this is not running. Please try again.',
    retryable: true,
  },
  STORAGE_INVALID_VALUE: {
    userMessage: 'Saved extension data is damaged or in an old format.',
    retryable: false,
  },
  STORAGE_FAILED: { userMessage: 'The browser could not save extension data.', retryable: true },
  DB_VERSION_NEWER: {
    userMessage: 'Local data was created by a newer version of the extension. Please update it.',
    retryable: false,
  },
  DB_BLOCKED: {
    userMessage: 'Another extension window is using old local data. Close it and try again.',
    retryable: true,
  },
  DB_MIGRATION_FAILED: {
    userMessage: 'Local data could not be upgraded. Your existing data was kept.',
    retryable: false,
  },
  DB_INVALID_RECORD: { userMessage: 'A saved local record is damaged.', retryable: false },
  DB_FAILED: { userMessage: 'The browser could not read or write local data.', retryable: true },
  VAULT_NOT_FOUND: { userMessage: 'No vault has been set up yet.', retryable: false },
  VAULT_EXISTS: { userMessage: 'A vault already exists in this browser.', retryable: false },
  VAULT_LOCKED: { userMessage: 'Unlock your vault first.', retryable: false },
  VAULT_WRONG_PASSPHRASE: { userMessage: 'Wrong passphrase.', retryable: true },
  VAULT_WAIT: {
    userMessage: 'Too many wrong passphrases. Please wait before trying again.',
    retryable: true,
  },
  VAULT_WEAK_PASSPHRASE: { userMessage: 'This passphrase is too short.', retryable: false },
  VAULT_CORRUPT: {
    userMessage: 'Saved keys are damaged or were changed outside the extension. Reset the vault.',
    retryable: false,
  },
} as const satisfies Record<string, { userMessage: string; retryable: boolean }>;

export const APP_ERROR_CODES = Object.keys(CATALOGUE) as (keyof typeof CATALOGUE)[];
export const AppErrorCode = z.enum(APP_ERROR_CODES as [keyof typeof CATALOGUE]);
export type AppErrorCode = z.infer<typeof AppErrorCode>;

/** Extra fields that are safe to log and to send to another context (no secrets, no prices). */
export const SafeDetails = z.record(
  z.string().max(64),
  z.union([z.string().max(300), z.number(), z.boolean(), z.null()]),
);
export type SafeDetails = z.infer<typeof SafeDetails>;

/** Error as it crosses the message bus (API_CONTRACTS 5.1). `cause` never crosses. */
export const AppErrorWire = z.strictObject({
  code: AppErrorCode,
  message: z.string().max(300),
  retryable: z.boolean(),
  details: SafeDetails.optional(),
});
export type AppErrorWire = z.infer<typeof AppErrorWire>;

export interface AppErrorOptions {
  userMessage?: string;
  safeDetails?: SafeDetails;
  cause?: unknown;
  retryable?: boolean;
}

export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: AppErrorCode;
  readonly userMessage: string;
  readonly safeDetails: SafeDetails;
  readonly retryable: boolean;

  constructor(code: AppErrorCode, options: AppErrorOptions = {}) {
    const entry = CATALOGUE[code];
    const userMessage = options.userMessage ?? entry.userMessage;
    // `message` = code + user text only; the cause's text is never copied into it.
    super(`${code}: ${userMessage}`, options.cause === undefined ? {} : { cause: options.cause });
    this.code = code;
    this.userMessage = userMessage;
    this.safeDetails = cleanDetails(options.safeDetails ?? {});
    this.retryable = options.retryable ?? entry.retryable;
  }

  /** Serialisable form for the message bus. Details are redacted again (defence in depth). */
  toWire(): AppErrorWire {
    const wire: AppErrorWire = {
      code: this.code,
      message: this.userMessage.slice(0, 300),
      retryable: this.retryable,
    };
    if (Object.keys(this.safeDetails).length > 0) wire.details = this.safeDetails;
    return wire;
  }

  /** Rebuilds an AppError received from another context. Unknown shapes become INVALID_MESSAGE. */
  static fromWire(raw: unknown): AppError {
    const parsed = AppErrorWire.safeParse(raw);
    if (!parsed.success) return new AppError('INVALID_MESSAGE');
    const { code, message, retryable, details } = parsed.data;
    return new AppError(code, {
      userMessage: message,
      retryable,
      ...(details === undefined ? {} : { safeDetails: details }),
    });
  }

  /** Wraps anything thrown into an AppError; existing AppErrors pass through unchanged. */
  static from(error: unknown, fallback: AppErrorCode = 'INTERNAL'): AppError {
    if (error instanceof AppError) return error;
    return new AppError(fallback, { cause: error });
  }
}

export function isAppError(error: unknown, code?: AppErrorCode): error is AppError {
  return error instanceof AppError && (code === undefined || error.code === code);
}

function cleanDetails(details: SafeDetails): SafeDetails {
  const redacted = redact(details);
  const parsed = SafeDetails.safeParse(redacted);
  return parsed.success ? parsed.data : {};
}
