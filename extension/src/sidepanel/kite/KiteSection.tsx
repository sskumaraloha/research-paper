// Side-panel Kite card (FRONTEND_DESIGN 3.1/3.7): set up (Step 4.1) and connect (Step 4.2).
import { zodResolver } from '@hookform/resolvers/zod';
import { AppError, type KiteConnection } from '@ocl/shared';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, Notice, SubmitButton } from '../account/forms';
import { useKiteSetup } from './kiteSetupApi';
import { KiteWizard } from './KiteWizard';

interface State {
  vault: { exists: boolean; unlocked: boolean };
  kite: KiteConnection;
}

export function KiteSection({
  onWizard,
}: {
  onWizard: (open: boolean) => void;
}): React.JSX.Element {
  const { request, launchWebAuthFlow } = useKiteSetup();
  const [state, setState] = useState<State | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [askPassphrase, setAskPassphrase] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const load = useCallback(() => {
    Promise.all([request('vault.status', {}), request('kite.status', {})]).then(
      ([vault, kite]) => {
        setState({ vault, kite });
      },
      (raw: unknown) => {
        setNotice({ kind: 'error', text: AppError.from(raw).userMessage });
      },
    );
  }, [request]);
  useEffect(load, [load]);

  const toggle = (next: boolean): void => {
    setOpen(next);
    onWizard(next);
    if (!next) load();
  };

  /** prepare (service worker) -> Kite login window (here: needs the click) -> complete. */
  const connect = async (): Promise<void> => {
    setNotice(null);
    setConnecting(true);
    try {
      const { loginUrl } = await request('kite.login.prepare', {});
      let finalUrl: string | undefined;
      try {
        finalUrl = await launchWebAuthFlow(loginUrl);
      } catch {
        throw new AppError('KITE_LOGIN_CANCELLED'); // window closed / not approved
      }
      if (finalUrl === undefined) throw new AppError('KITE_LOGIN_CANCELLED');
      const kite = await request('kite.login.complete', { finalUrl });
      setState((s) => (s === null ? s : { ...s, kite }));
      setNotice({
        kind: 'ok',
        text: `Connected to Kite as ${kite.userIdMasked ?? 'your account'}.`,
      });
    } catch (raw: unknown) {
      const e = AppError.from(raw);
      if (e.code === 'VAULT_LOCKED') setAskPassphrase(true);
      else setNotice({ kind: 'error', text: e.userMessage });
    } finally {
      setConnecting(false);
    }
  };

  const onConnectClick = (): void => {
    if (state?.vault.unlocked === false) setAskPassphrase(true);
    else void connect();
  };

  if (open) {
    return (
      <KiteWizard
        onDone={() => {
          toggle(false);
        }}
        onCancel={() => {
          toggle(false);
        }}
      />
    );
  }
  return (
    <section aria-labelledby="kite-title" className="card">
      <h2 id="kite-title">Kite connection</h2>
      {state === null ? null : !state.vault.exists ? (
        <>
          <p data-testid="kite-status">
            Not set up yet. Your Kite keys stay in this browser - never on our server.
          </p>
          <button
            type="button"
            onClick={() => {
              toggle(true);
            }}
          >
            Set up Kite connection
          </button>
        </>
      ) : state.kite.connected ? (
        <p data-testid="kite-status">
          Connected to Kite as <strong data-testid="kite-user">{state.kite.userIdMasked}</strong>.
        </p>
      ) : (
        <>
          <p data-testid="kite-status">
            Your Kite keys are saved in this browser&apos;s encrypted vault. Not connected.
          </p>
          {askPassphrase ? (
            <UnlockForm
              onUnlocked={() => {
                setAskPassphrase(false);
                setState((s) => (s === null ? s : { ...s, vault: { ...s.vault, unlocked: true } }));
                void connect();
              }}
            />
          ) : (
            <button
              type="button"
              disabled={connecting}
              aria-busy={connecting}
              onClick={onConnectClick}
            >
              {connecting ? 'Waiting for Kite login...' : 'Connect Kite'}
            </button>
          )}
          <p className="hint">
            Kite opens its own login window. Your Zerodha password is typed there, never here.
          </p>
        </>
      )}
      {notice === null ? null : <Notice kind={notice.kind}>{notice.text}</Notice>}
    </section>
  );
}

const UnlockSchema = z.object({ passphrase: z.string().min(1, 'Enter your vault passphrase.') });
type UnlockForm = z.infer<typeof UnlockSchema>;

/** KITE 2.3: unlock the vault before connecting (wrong passphrase / wait handled by the vault). */
function UnlockForm({ onUnlocked }: { onUnlocked: () => void }): React.JSX.Element {
  const { request } = useKiteSetup();
  const { register, handleSubmit, setError, formState } = useForm<UnlockForm>({
    resolver: zodResolver(UnlockSchema),
    defaultValues: { passphrase: '' },
  });
  const onSubmit = async (v: UnlockForm): Promise<void> => {
    try {
      await request('vault.unlock', v);
      onUnlocked();
    } catch (raw: unknown) {
      setError('passphrase', { type: 'server', message: AppError.from(raw).userMessage });
    }
  };
  return (
    <form noValidate aria-label="Unlock vault" onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
      <Field
        label="Vault passphrase"
        type="password"
        autoComplete="current-password"
        hint="Your vault is locked. Unlock it to connect."
        registration={register('passphrase')}
        error={formState.errors.passphrase}
      />
      <SubmitButton busy={formState.isSubmitting}>Unlock and connect</SubmitButton>
    </form>
  );
}
