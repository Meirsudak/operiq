import { afterEach, expect, it, vi } from 'vitest';
import { chatPrompt, chats, readChatDraft } from '../src/chatPrompt';
import { authUrl, connectRouter, exchangeCode } from '../src/openRouter';

afterEach(() => vi.unstubAllGlobals());

it('copies the request as data without adding task information to chat links', () => {
  const input = 'Prepare "sample"\nConfirm delivery';
  expect(JSON.parse(chatPrompt(input).split('\n').pop()!)).toBe(input);
  for (const url of Object.values(chats)) if (url) expect(new URL(url).search).toBe('');
});

it('imports only text from fenced JSON and ignores attempted task actions', () => {
  const draft = { title: 'Pack supplies', details: 'Check quantity' };
  const reply = JSON.stringify({
    ...draft,
    mode: 'open',
    recipient: 'Someone',
    action: 'approve',
    due: '2026-12-23T17:00',
  });
  expect(readChatDraft(reply)).toEqual(draft);
  expect(readChatDraft('```json\n' + reply + '\n```')).toEqual(draft);
  expect(() => readChatDraft('not JSON')).toThrow();
  expect(() => readChatDraft('x'.repeat(10001))).toThrow();
  expect(() => readChatDraft('{"title":"Run","details":[]}')).toThrow();
});

it('uses an S256 challenge without including the verifier in the OpenRouter URL', async () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const callback = 'https://example.com/operiq/openrouter.html';
  const url = new URL(await authUrl(callback, verifier, 'example'));
  expect(url.searchParams.get('state')).toBe('example');
  expect(url.searchParams.get('expiration')).toBe('1-hour');
  expect(url.origin).toBe('https://openrouter.ai');
  expect(url.searchParams.get('callback_url')).toBe(callback);
  expect(url.searchParams.get('code_challenge')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  expect(url.href).not.toContain(verifier);
});

it('binds the callback to the pending popup and exchanges the code once', async () => {
  const close = vi.fn();
  const replace = vi.fn((url: string) => {
    const auth = new URL(url);
    const channel = new BroadcastChannel('operiq-openrouter-' + auth.searchParams.get('state'));
    channel.postMessage({ code: 'one-time' });
    channel.close();
  });
  vi.stubGlobal('location', { origin: 'https://example.com' });
  vi.stubGlobal('window', { open: () => ({ location: { replace }, close }) });
  const mock = vi.fn().mockResolvedValue(Response.json({ key: 'sk-or-example-key' }));
  vi.stubGlobal('fetch', mock);
  expect(await connectRouter(AbortSignal.timeout(2000))).toBe('sk-or-example-key');
  expect(close).toHaveBeenCalledOnce();
  expect(mock).toHaveBeenCalledOnce();
  const [url, init] = mock.mock.calls[0];
  expect(url).toBe('https://openrouter.ai/api/v1/auth/keys');
  expect(init.redirect).toBe('error');
  expect(JSON.parse(init.body)).toMatchObject({
    code: 'one-time',
    code_challenge_method: 'S256',
    code_verifier: expect.stringMatching(/^[a-f0-9]{64}$/),
  });
});

it('cancels pending sign-in without a key exchange and hides provider error bodies', async () => {
  const controller = new AbortController();
  vi.stubGlobal('location', { origin: 'https://example.com' });
  vi.stubGlobal('window', { open: () => ({ location: { replace: () => controller.abort() }, close: vi.fn() }) });
  const mock = vi.fn().mockResolvedValue(new Response('sensitive content', { status: 403 }));
  vi.stubGlobal('fetch', mock);
  await expect(connectRouter(controller.signal)).rejects.toThrow('cancelled');
  expect(mock).not.toHaveBeenCalled();
  await expect(exchangeCode('code', 'verifier', new AbortController().signal)).rejects.toThrow(
    /^Authorization failed$/,
  );
});
