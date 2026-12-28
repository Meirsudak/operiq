import type { TaskDraft } from '../convex/providers/taskDraft';

// Invalidate generated fields before the network call, even if it later fails.
// Keep manual fields intact on a failed first attempt.
export async function requestDraft(options: {
  generated: boolean;
  clear: () => void;
  current: () => boolean;
  generate: () => Promise<TaskDraft>;
}): Promise<TaskDraft | undefined> {
  if (options.generated) options.clear();
  try {
    const draft = await options.generate();
    return options.current() ? draft : undefined;
  } catch (error) {
    if (options.current()) throw error;
  }
}

export const providerNames = { openrouter: 'OpenRouter', openai: 'OpenAI', gemini: 'Google Gemini' };
