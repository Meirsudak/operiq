function randomHex(size: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(size)), (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function authUrl(callback: string, verifier: string, state: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const url = new URL('https://openrouter.ai/auth');
  url.searchParams.set('callback_url', callback);
  url.searchParams.set('state', state);
  url.searchParams.set('expiration', '1-hour');
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.href;
}

export async function exchangeCode(code: string, verifier: string, signal: AbortSignal): Promise<string> {
  const response = await fetch('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!response.ok) throw new Error('Authorization failed');
  const key: unknown = (await response.json())?.key;
  if (typeof key !== 'string' || !/^sk-or-[!-~]{8,506}$/.test(key)) throw new Error('Invalid response');
  return key;
}

// Keep the verifier in this tab. A separate callback page avoids WorkOS handling the provider code.
export async function connectRouter(signal: AbortSignal) {
  const verifier = randomHex(32);
  const state = randomHex(24);
  const callback = new URL(import.meta.env.BASE_URL + 'openrouter.html', location.origin);
  const channel = new BroadcastChannel('operiq-openrouter-' + state);
  const popup = window.open('about:blank', '_blank', 'popup,width=560,height=740');
  if (!popup) {
    channel.close();
    throw new Error('Popup blocked');
  }
  popup.opener = null;
  try {
    const url = await authUrl(callback.href, verifier, state);
    signal.throwIfAborted();
    const code = await new Promise<string>((resolve, reject) => {
      const stop = () => reject(new Error('Authorization cancelled'));
      signal.addEventListener('abort', stop, { once: true });
      channel.onmessage = ({ data }) => {
        signal.removeEventListener('abort', stop);
        if (typeof data?.code === 'string' && data.code && data.code.length <= 2048) resolve(data.code);
        else stop();
      };
      popup.location.replace(url);
    });
    return await exchangeCode(code, verifier, signal);
  } finally {
    channel.close();
    popup.close();
  }
}
