import { useState } from 'react';
import { useAction, useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';

export function Connections({ orgId }: { orgId: Id<'organizations'> }) {
  const status = useQuery(api.integrations.status, { orgId });
  const run = useAction(api.integrations.run);
  const [pending, setPending] = useState(false);
  const [link, setLink] = useState('');
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof run>>>();
  async function execute(operation: 'connect' | 'check' | 'disconnect' | 'test') {
    setPending(true);
    setOutcome(undefined);
    try {
      const result = await run({ orgId, operation });
      if (result.url) setLink(result.url);
      if (result.busy || result.disconnected) setLink('');
      setOutcome(result);
    } catch {
      setOutcome({ message: 'Request unavailable. Check your access or try again later.' });
    } finally {
      setPending(false);
    }
  }
  if (!status) return <p>Checking connections…</p>;
  const format = (n: number) =>
    new Date(n).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <div className="activity">
        <strong>Google Calendar via Composio</strong>
        <small>
          {!status.calendar
            ? 'Not configured'
            : status.verifiedAt
              ? 'Last checked ' + new Date(status.verifiedAt).toLocaleString()
              : status.linked
                ? 'Needs verification'
                : 'Not connected'}
        </small>
      </div>
      {status.calendar && (
        <>
          <p className="muted">
            Check your primary calendar for the next 24 hours. Only you see busy times. Operiq does not store events or
            make changes.
          </p>
          <div className="actions">
            {!status.linked ? (
              <button disabled={pending} onClick={() => void execute('connect')}>
                Connect my calendar
              </button>
            ) : (
              <>
                {link && (
                  <a href={link} target="_blank" rel="noopener noreferrer">
                    Authorize Google Calendar ↗
                  </a>
                )}
                <button disabled={pending} onClick={() => void execute('check')}>
                  Check my availability
                </button>
                <button disabled={pending} onClick={() => void execute('disconnect')}>
                  Disconnect calendar
                </button>
              </>
            )}
          </div>
        </>
      )}
      <div className="activity">
        <strong>Sentry</strong>
        <small>{status.monitoring ? 'Staging error reporting enabled' : 'Disabled'}</small>
      </div>
      {status.monitoring && status.owner && (
        <button disabled={pending} onClick={() => void execute('test')}>
          Send synthetic test error
        </button>
      )}
      <div role="status">{pending ? 'Working…' : outcome?.message}</div>
      {status.linked && outcome?.busy?.length ? (
        <ul>
          {outcome.busy.map(({ start, end }) => (
            <li key={start}>
              {format(start)} – {format(end)}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
