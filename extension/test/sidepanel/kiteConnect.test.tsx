// @vitest-environment jsdom
// Step 4.2 component tests: the "Connect Kite" button (unlock if locked -> login window -> result).
import { AppError, type KiteConnection } from '@ocl/shared';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KiteSetupProvider, type KiteSetupDeps } from '../../src/sidepanel/kite/kiteSetupApi';
import { KiteSection } from '../../src/sidepanel/kite/KiteSection';
import './domMatchers';

const LOGIN_URL =
  'https://kite.zerodha.com/connect/login?v=3&api_key=kitetestkey1234&redirect_params=state%3Dx';
const FINAL =
  'https://meifdjhfogjajeieamkoadpeigcaglpp.chromiumapp.org/?status=success&request_token=abcdef123';
const CONNECTED: KiteConnection = { connected: true, userIdMasked: 'AB••34', shortName: 'Asha' };
const DISCONNECTED: KiteConnection = { connected: false, userIdMasked: null, shortName: null };

function setup(opts: {
  unlocked?: boolean;
  complete?: () => Promise<KiteConnection>;
  launch?: KiteSetupDeps['launchWebAuthFlow'];
  unlock?: () => Promise<Record<string, never>>;
}) {
  const calls: string[] = [];
  const handlers: Record<string, (p: unknown) => Promise<unknown>> = {
    'vault.status': () => Promise.resolve({ exists: true, unlocked: opts.unlocked ?? true }),
    'kite.status': () => Promise.resolve(DISCONNECTED),
    'kite.login.prepare': () => Promise.resolve({ loginUrl: LOGIN_URL }),
    'kite.login.complete': () => (opts.complete ?? (() => Promise.resolve(CONNECTED)))(),
    'vault.unlock': () => (opts.unlock ?? (() => Promise.resolve({})))(),
  };
  const launch = vi.fn(opts.launch ?? (() => Promise.resolve(FINAL)));
  const deps: KiteSetupDeps = {
    request: ((type: string, payload: unknown) => {
      calls.push(type);
      const h = handlers[type];
      if (h === undefined) return Promise.reject(new Error(`unexpected ${type}`));
      return h(payload);
    }) as KiteSetupDeps['request'],
    redirectUrl: () => 'https://x.chromiumapp.org/',
    copyText: () => Promise.resolve(),
    launchWebAuthFlow: launch,
  };
  const user = userEvent.setup();
  render(
    <KiteSetupProvider value={deps}>
      <KiteSection onWizard={() => undefined} />
    </KiteSetupProvider>,
  );
  return { user, calls, launch };
}

afterEach(() => {
  cleanup();
});

describe('Connect Kite', () => {
  it('success: opens the official login URL and shows the masked user id', async () => {
    const { user, calls, launch } = setup({});
    await user.click(await screen.findByRole('button', { name: 'Connect Kite' }));
    expect(await screen.findByTestId('kite-user')).toHaveTextContent('AB••34');
    expect(launch).toHaveBeenCalledWith(LOGIN_URL);
    expect(calls).toEqual([
      'vault.status',
      'kite.status',
      'kite.login.prepare',
      'kite.login.complete',
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('Connected to Kite as AB••34.');
  });

  it('a locked vault asks for the passphrase first, then connects', async () => {
    const { user, calls } = setup({ unlocked: false });
    await user.click(await screen.findByRole('button', { name: 'Connect Kite' }));
    const form = await screen.findByRole('form', { name: 'Unlock vault' });
    expect(form).toBeInTheDocument();
    await user.type(screen.getByLabelText('Vault passphrase'), 'four unrelated words here');
    await user.click(screen.getByRole('button', { name: 'Unlock and connect' }));
    expect(await screen.findByTestId('kite-user')).toHaveTextContent('AB••34');
    expect(calls).toContain('vault.unlock');
    expect(calls.indexOf('vault.unlock')).toBeLessThan(calls.indexOf('kite.login.prepare'));
  });

  it('a wrong passphrase is shown on the field', async () => {
    const { user } = setup({
      unlocked: false,
      unlock: () => Promise.reject(new AppError('VAULT_WRONG_PASSPHRASE')),
    });
    await user.click(await screen.findByRole('button', { name: 'Connect Kite' }));
    await user.type(await screen.findByLabelText('Vault passphrase'), 'wrong one');
    await user.click(screen.getByRole('button', { name: 'Unlock and connect' }));
    expect(await screen.findByText('Wrong passphrase.')).toBeInTheDocument();
  });

  it('user cancels the Kite window -> "cancelled", no exchange', async () => {
    const { user, calls } = setup({
      launch: () => Promise.reject(new Error('The user did not approve access.')),
    });
    await user.click(await screen.findByRole('button', { name: 'Connect Kite' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The Kite login was cancelled.');
    expect(calls).not.toContain('kite.login.complete');
    expect(screen.getByRole('button', { name: 'Connect Kite' })).not.toBeDisabled();
  });

  it("a rejected login (wrong secret) shows our message, not Kite's", async () => {
    const { user } = setup({ complete: () => Promise.reject(new AppError('KITE_TOKEN_REJECTED')) });
    await user.click(await screen.findByRole('button', { name: 'Connect Kite' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check that the API secret matches your app',
    );
  });
});
