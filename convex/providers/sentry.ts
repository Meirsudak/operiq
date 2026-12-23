import type { DraftFailure } from './taskDraft';
// Only the isolated staging deployment may send these fixed categories.
// Do not forward error objects, stack traces, request metadata or user context.
type Category = 'calendar' | 'voice' | `draft.${DraftFailure['reason']}` | 'photon' | 'synthetic';
function destination() {
  if (process.env.CONVEX_CLOUD_URL !== 'https://animated-grasshopper-883.convex.cloud') return;
  const match = /^https:\/\/([a-f0-9]{32})@(o\d+\.ingest(?:\.[a-z]+)?\.sentry\.io)\/(\d+)$/.exec(
    process.env.SENTRY_DSN ?? '',
  );
  if (match) return { url: 'https://' + match[2] + '/api/' + match[3] + '/envelope/', key: match[1] };
}
export const reportingEnabled = () => !!destination();
export async function reportFailure(category: Category) {
  const sink = destination();
  if (!sink) return false;
  try {
    const event_id = crypto.randomUUID().replace(/-/g, '');
    const event = {
      event_id,
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      environment: 'staging',
      level: 'error',
      message: 'Operiq staging · ' + category,
    };
    const response = await fetch(sink.url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': 'Sentry sentry_version=7, sentry_key=' + sink.key,
      },
      body: [{ event_id }, { type: 'event' }, event].map((x) => JSON.stringify(x)).join('\n') + '\n',
    });
    return response.ok;
  } catch {
    return false;
  }
}
