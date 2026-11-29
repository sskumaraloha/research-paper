// Service-worker handlers for the Kite setup wizard (Step 4.1) and login (Step 4.2). Creates the vault with the user's
// passphrase and seals the Kite keys into it. Purely local: no network call of any kind (A1) - the
// unit test asserts fetch is never called.
import { AppError, type KiteMessages, type Logger } from '@ocl/shared';
import type { Handlers } from '../bus/server';
import type { Vault } from '../vault/vault';
import type { KiteLoginService } from './kiteLogin';

export function createKiteSetupHandlers(deps: {
  vault: Vault;
  login: KiteLoginService;
  logger: Logger;
}): Handlers<KiteMessages, 'SERVICE_WORKER'> {
  const { vault, login, logger } = deps;
  return {
    'vault.status': async () => {
      const s = await vault.status();
      return { exists: s.exists, unlocked: s.unlocked };
    },
    'kite.saveCredentials': async ({ apiKey, apiSecret, passphrase }) => {
      const status = await vault.status();
      if (status.exists) {
        // Re-setup of an existing vault (unlock / reset) comes with the vault screens (Step 4.x).
        throw new AppError('VAULT_EXISTS');
      }
      await vault.createVault(passphrase); // checks the minimum length (VAULT_WEAK_PASSPHRASE)
      try {
        await vault.putSecret('kite', { apiKey, apiSecret });
      } catch (error: unknown) {
        await vault.wipe(); // never leave a half-created vault behind
        throw error;
      }
      logger.info('kite: credentials saved to the local vault');
      return { saved: true as const };
    },
    'vault.unlock': async ({ passphrase }) => {
      await vault.unlock(passphrase);
      return {};
    },
    'kite.login.prepare': () => login.prepare(),
    'kite.login.complete': ({ finalUrl }) => login.complete(finalUrl),
    'kite.status': () => login.status(),
  };
}
