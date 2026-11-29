// Vitest (unit tests, TEST_STRATEGY 3.1 "FU"). Node environment: WebCrypto and
// structuredClone come from Node 22; IndexedDB from fake-indexeddb (test-only).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'extension/test/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
    testTimeout: 10_000,
  },
});
