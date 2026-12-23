import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateTaskDraft, parseTaskDraft } from '../convex/providers/taskDraft';

afterEach(() => vi.unstubAllGlobals());
describe('AI task draft adapter', () => {
  it('only returns allowlisted draft fields, never model-supplied actions', () => {
    expect(
      parseTaskDraft('{"title":" Prepare order ","details":"Pack supplies","action":"delete","assigneeId":"other"}'),
    ).toEqual({ title: 'Prepare order', details: 'Pack supplies' });
  });
  it('rejects malformed or oversized outputs', () => {
    expect(() => parseTaskDraft('not json')).toThrow('invalid');
    expect(() => parseTaskDraft(JSON.stringify({ title: 'x'.repeat(161), details: '' }))).toThrow('invalid');
  });
  it('uses a bounded provider request and returns a draft', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"title":"Pack supplies","details":"Prepare the order"}' } }],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(
      await generateTaskDraft(
        { provider: 'openai', model: 'test-model', apiKey: 'test-key' },
        'pack supplies',
        'Keep short',
      ),
    ).toEqual({ title: 'Pack supplies', details: 'Prepare the order' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.openai.com/v1/chat/completions',
      expect.objectContaining({ redirect: 'error', body: expect.stringContaining('"max_completion_tokens":600') }),
    );
  });
  it('does not expose upstream errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private information', { status: 429 })));
    await expect(
      generateTaskDraft({ provider: 'gemini', model: 'test-model', apiKey: 'test-key' }, 'pack supplies', ''),
    ).rejects.toThrow('rejected the request');
  });
});

import { requestDraft } from '../src/requestDraft';

describe('Gemini checklist regression', () => {
  const config = { provider: 'gemini' as const, model: 'gemini-helium', apiKey: 'fake' };
  it('allows a bounded longer checklist and decodes complete JSON', async () => {
    const draft = { title: 'Demo checklist', details: 'Confirm the sample order.\nVerify the packing slip.' };
    const mock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(draft) } }] }),
      );
    vi.stubGlobal('fetch', mock);
    expect(
      await generateTaskDraft(
        config,
        'Prepare the demo checklist. Include two checks: confirm the sample order and verify the packing slip. Normal priority.',
        '',
      ),
    ).toEqual(draft);
    expect(JSON.parse(mock.mock.calls[0][1].body).max_tokens).toBe(2048);
  });
  it.each([
    ['length', 'truncated'],
    ['MAX_TOKENS', 'truncated'],
    ['content_filter', 'filtered'],
    ['stop', 'invalid'],
  ])('discards incomplete or invalid output for %s', async (finish_reason, reason) => {
    const mock = vi
      .fn()
      .mockResolvedValue(Response.json({ choices: [{ finish_reason, message: { content: 'private output' } }] }));
    vi.stubGlobal('fetch', mock);
    await expect(generateTaskDraft(config, 'private request', '')).rejects.toMatchObject({ reason });
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it('clears an earlier AI result before a failed follow-up without overwriting manual input', async () => {
    let title = 'Check stock';
    const options = {
      generated: true,
      clear: () => {
        title = '';
      },
      current: () => true,
      generate: async () => {
        throw new Error('failed');
      },
    };
    await expect(requestDraft(options)).rejects.toThrow('failed');
    expect(title).toBe('');
    title = 'Manual edit';
    await expect(requestDraft({ ...options, generated: false })).rejects.toThrow('failed');
    expect(title).toBe('Manual edit');
  });
  it('ignores a late model response when a different inbox request is open', async () => {
    const result = await requestDraft({
      generated: false,
      clear: vi.fn(),
      current: () => false,
      generate: async () => ({ title: 'Old title', details: '' }),
    });
    expect(result).toBeUndefined();
  });
});
