// Side panel = the main app (FRONTEND_DESIGN 1). Step 2.2 only proves the wiring.
import { useEffect } from 'react';
import { usePing } from '../shared/usePing';

export function App(): React.JSX.Element {
  const { state, ping } = usePing();
  useEffect(() => {
    ping();
  }, [ping]);

  return (
    <main>
      <h1>Option Chain Learning Tool</h1>
      <p className="muted">
        Skeleton (Step 2.2): checks that every part of the extension can talk to the others.
      </p>
      <p>
        Round-trip:{' '}
        <strong
          data-testid="ping-status"
          className={state.status === 'ok' ? 'ok' : state.status === 'error' ? 'fail' : undefined}
        >
          {state.status}
        </strong>
        {state.status === 'ok' ? (
          <span data-testid="ping-ms"> ({state.roundTripMs} ms)</span>
        ) : null}
        {state.status === 'error' ? <span data-testid="ping-error"> - {state.message}</span> : null}
      </p>
      {state.status === 'ok' ? (
        <table aria-label="Ping hops">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Context</th>
              <th scope="col">Time</th>
            </tr>
          </thead>
          <tbody>
            {state.reply.hops.map((hop, index) => (
              <tr key={`${hop.context}-${String(index)}`} data-testid="ping-hop">
                <td>{index + 1}</td>
                <td>{hop.context}</td>
                <td>{new Date(hop.at).toISOString().slice(11, 23)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <button type="button" onClick={ping} disabled={state.status === 'pending'}>
        Ping again
      </button>
    </main>
  );
}
