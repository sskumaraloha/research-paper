// Versioned Kite onboarding config (KITE_INTEGRATION_DESIGN 1.2, CLAUDE.md A5): the plan price and
// links live HERE, never in UI strings. Validated with zod when the module loads (fail fast).
import { z } from 'zod';

export const KiteConfigSchema = z.strictObject({
  version: z.literal(1),
  plans: z.strictObject({
    connect: z.strictObject({
      monthlyPriceInr: z.number().positive().max(100_000),
      perApp: z.boolean(),
      /** Unknown until verified (EF-A). */
      gstIncluded: z.boolean().nullable(),
      source: z.string().min(1),
      checkedOn: z.iso.date(),
      /** "Verify on Zerodha's site" link. */
      priceCheckUrl: z.url({ protocol: /^https$/ }),
    }),
    personal: z.strictObject({ liveData: z.boolean(), historicalData: z.boolean() }),
  }),
  /** Where apps are created (EF-A: Kite developer console). */
  developerConsoleUrl: z.url({ protocol: /^https$/ }),
  /** Step 4.2 - login + REST (EF-A, re-verified against pykiteconnect 2f67c46 on 2026-11-29). */
  login: z.strictObject({
    url: z.url({ protocol: /^https$/ }),
    /** Validity of the CSRF `state` echoed through redirect_params (KITE 3.3 [TA]). */
    stateTtlSeconds: z.int().min(60).max(3600),
  }),
  api: z.strictObject({
    baseUrl: z.url({ protocol: /^https$/ }),
    /** X-Kite-Version header (EF-A "Request signing"). */
    version: z.literal('3'),
    /** Per-request timeout; pykiteconnect's default is 7 s. */
    timeoutMs: z.int().min(1000).max(60_000),
  }),
});
export type KiteConfig = z.infer<typeof KiteConfigSchema>;

export const KITE_CONFIG: KiteConfig = KiteConfigSchema.parse({
  version: 1,
  plans: {
    connect: {
      monthlyPriceInr: 500,
      perApp: true,
      gstIncluded: null,
      source: "support.zerodha.com 'What are the charges for Kite APIs' (search snippet; EF-A)",
      checkedOn: '2026-11-28',
      // Exact article URL NOT VERIFIED (kite.trade/zerodha.com blocked in the build session) -
      // owner to supply; the support home page is the safe fallback (KITE_INTEGRATION_DESIGN 1.2).
      priceCheckUrl: 'https://support.zerodha.com/',
    },
    personal: { liveData: false, historicalData: false },
  },
  developerConsoleUrl: 'https://developers.kite.trade/',
  login: { url: 'https://kite.zerodha.com/connect/login', stateTtlSeconds: 600 },
  api: { baseUrl: 'https://api.kite.trade', version: '3', timeoutMs: 7000 },
});

/** "Rs 500" from config - the only place the number becomes text. */
export function connectPriceText(config: KiteConfig = KITE_CONFIG): string {
  return `Rs ${config.plans.connect.monthlyPriceInr.toLocaleString('en-IN')}`;
}
