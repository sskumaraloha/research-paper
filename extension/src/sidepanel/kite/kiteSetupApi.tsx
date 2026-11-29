// What the wizard needs from the outside world, injectable for tests: the bus to the service
// worker, the Kite redirect URL (chrome.identity) and the clipboard.
import {
  createLogger,
  kiteMessages,
  type KiteMessages,
  type PayloadIn,
  type ResponseOut,
} from '@ocl/shared';
import { createContext, useContext } from 'react';
import { createBusClient } from '../../core/bus/client';
import { chromeRuntime } from '../../core/bus/runtime';

export type KiteRequest = <K extends keyof KiteMessages>(
  type: K,
  payload: PayloadIn<KiteMessages[K]>,
) => Promise<ResponseOut<KiteMessages[K]>>;

export interface KiteSetupDeps {
  request: KiteRequest;
  /** chrome.identity.getRedirectURL() - "https://<extension-id>.chromiumapp.org/". */
  redirectUrl: () => string;
  copyText: (text: string) => Promise<void>;
  /** chrome.identity.launchWebAuthFlow (interactive): resolves with the final redirect URL. */
  launchWebAuthFlow: (url: string) => Promise<string | undefined>;
}

const KiteSetupContext = createContext<KiteSetupDeps | null>(null);
export const KiteSetupProvider = KiteSetupContext.Provider;

export function useKiteSetup(): KiteSetupDeps {
  const deps = useContext(KiteSetupContext);
  if (deps === null) throw new Error('KiteSetupProvider missing');
  return deps;
}

/** Real dependencies (inside the extension only). */
export function chromeKiteSetupDeps(): KiteSetupDeps {
  const client = createBusClient({
    registry: kiteMessages,
    self: 'SIDE_PANEL',
    runtime: chromeRuntime(),
    logger: createLogger({ scope: 'sidepanel:kite' }),
  });
  return {
    request: (type, payload) => client.request(type, payload),
    redirectUrl: () => chrome.identity.getRedirectURL(),
    copyText: (text) => navigator.clipboard.writeText(text),
    launchWebAuthFlow: (url) => chrome.identity.launchWebAuthFlow({ url, interactive: true }),
  };
}
