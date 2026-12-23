// Composio v3.1. Endpoint, calendar and time window are server controlled.
type Binding = { account: string; user: string };
export const calendarConfigured = () =>
  !!(process.env.COMPOSIO_API_KEY && process.env.COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID);

async function request(path: string, method: string, body?: object) {
  const key = process.env.COMPOSIO_API_KEY;
  if (!key) throw new Error('Calendar not configured');
  const response = await fetch('https://backend.composio.dev/api/v3.1/' + path, {
    method,
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (method === 'DELETE' && (response.ok || response.status === 404)) return null;
  if (!response.ok) throw new Error('Calendar service unavailable');
  return response.json();
}

export async function authorize(user: string) {
  const link = await request('connected_accounts/link', 'POST', {
    auth_config_id: process.env.COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID,
    user_id: user,
  });
  const url = new URL(link.redirect_url);
  if (
    url.protocol !== 'https:' ||
    !['connect.composio.dev', 'backend.composio.dev', 'app.composio.dev'].includes(url.host) ||
    url.username ||
    url.password ||
    typeof link.connected_account_id !== 'string' ||
    !/^[-\w]{1,160}$/.test(link.connected_account_id)
  )
    throw new Error('Invalid calendar link');
  return { account: link.connected_account_id as string, url: url.href };
}

export async function disconnect(account: string) {
  await request('connected_accounts/' + encodeURIComponent(account), 'DELETE');
}

export type Busy = { start: number; end: number };
export async function checkCalendar({ account, user }: Binding): Promise<Busy[] | null> {
  const info = await request('connected_accounts/' + encodeURIComponent(account), 'GET');
  if (
    info.id !== account ||
    info.user_id !== user ||
    info.toolkit?.slug !== 'googlecalendar' ||
    info.auth_config?.id !== process.env.COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID ||
    info.auth_config?.is_disabled ||
    info.auth_config?.auth_scheme !== 'OAUTH2' ||
    info.experimental?.account_type === 'SHARED'
  )
    throw new Error('Invalid connection');
  if (info.status !== 'ACTIVE') return null;
  const now = Date.now(),
    until = now + 86400000;
  const result = await request('tools/execute/proxy', 'POST', {
    connected_account_id: account,
    user_id: user,
    method: 'POST',
    endpoint: 'https://www.googleapis.com/calendar/v3/freeBusy',
    body: { timeMin: new Date(now).toISOString(), timeMax: new Date(until).toISOString(), items: [{ id: 'primary' }] },
  });
  const calendar = result.data?.calendars?.primary;
  if (result.status !== 200 || !Array.isArray(calendar?.busy) || calendar.errors?.length || calendar.busy.length > 500)
    throw new Error('Availability unavailable');
  return calendar.busy.map((slot: { start: string; end: string }) => {
    const start = Math.max(Date.parse(slot.start), now),
      end = Math.min(Date.parse(slot.end), until);
    if (!(start < end)) throw new Error('Invalid availability');
    return { start, end };
  });
}
