import { afterEach, describe, expect, it, vi } from 'vitest';
import { photonTransport } from '../convex/providers/photon';

const delivery = {
  projectId: 'synthetic',
  spaceId: 'space',
  senderId: 'agent',
  body: 'Hello',
  idempotencyKey: 'idempotent-1',
};
const transport = () => photonTransport({ apiKey: 'fake-test-key', projectId: 'synthetic' });
afterEach(() => vi.unstubAllGlobals());

describe('Photon transport', () => {
  it('rejects mismatched projects without contacting the provider', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await transport().sendText({ ...delivery, projectId: 'another' })).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('sends normalized text with the idempotency key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'message-1' })));
    vi.stubGlobal('fetch', fetchMock);
    expect(await transport().sendText(delivery)).toEqual({ ok: true, providerId: 'message-1' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.photon.codes/v1/projects/synthetic/messages',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Idempotency-Key': 'idempotent-1' }),
        body: JSON.stringify({ spaceId: 'space', senderId: 'agent', content: { type: 'text', format: 'plain', text: 'Hello' } }),
      }),
    );
  });
  it('returns a failure without exposing provider error details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('provider unavailable')));
    expect(await transport().sendText(delivery)).toEqual({ ok: false });
  });
});
