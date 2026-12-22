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
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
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
