import { ConvexError } from 'convex/values';
import type { DraftProvider } from './taskDraft';

export const bases = {
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
};

export function checkKey(key: string, provider: DraftProvider) {
  if (
    (key.startsWith('sk-or-') && provider !== 'openrouter') ||
    (key.startsWith('sk-proj-') && provider !== 'openai') ||
    (key.startsWith('AIza') && provider !== 'gemini')
  )
    throw new ConvexError('This key appears to belong to another provider. Check the provider selection.');
  if (!/^[!-~]{8,512}$/.test(key)) throw new ConvexError('Enter a valid API key without spaces.');
}

export function validModel(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/.test(id);
}

function chatModel(provider: DraftProvider, item: unknown): string[] {
  if (!item || typeof item !== 'object' || !('id' in item) || !validModel(item.id)) return [];
  const id = item.id.replace(/^models\//, '');
  if (!validModel(id)) return [];
  if (provider === 'openai' && !/^(gpt-|chatgpt-|o[134](?:-|$)|ft:gpt-)/i.test(id)) return [];
  if (provider === 'gemini' && !/^(gemini-|gemma-)/i.test(id)) return [];
  if (
    provider !== 'openrouter' &&
    /embed|image|audio|realtime|transcribe|tts|search|codex|instruct|computer-use|deep-research|moderation|robotics/i.test(
      id,
    )
  )
    return [];
  if (provider === 'openrouter') {
    const arch = 'architecture' in item && item.architecture;
    if (arch && typeof arch === 'object') {
      for (const field of ['input_modalities', 'output_modalities'] as const) {
        const modes = Reflect.get(arch, field);
        if (Array.isArray(modes) && !modes.includes('text')) return [];
      }
    }
  }
  return [id];
}

export async function listModels(provider: DraftProvider, apiKey: string): Promise<string[]> {
  checkKey(apiKey, provider);
  const google = provider === 'gemini';
  const url = google
    ? 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000'
    : bases[provider] + (provider === 'openrouter' ? '/models/user' : '/models');
  try {
    const response = await fetch(url, {
      headers: google ? { 'x-goog-api-key': apiKey } : { Authorization: 'Bearer ' + apiKey },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if ([401, 403].includes(response.status))
      throw new ConvexError('Check the API key and its model list permissions.');
    if (response.status === 429) throw new ConvexError('Provider rate limit reached. Try again later.');
    if (!response.ok) throw new Error();
    const result = await response.json();
    const data: unknown = google ? result?.models : result?.data;
    if (!Array.isArray(data)) throw new Error();
    const models = [
      ...new Set(
        data.flatMap((item) => {
          if (!google) return chatModel(provider, item);
          if (
            !Array.isArray(item?.supportedGenerationMethods) ||
            !item.supportedGenerationMethods.includes('generateContent')
          )
            return [];
          return chatModel(provider, { id: item.name });
        }),
      ),
    ].sort();
    if (!models.length) throw new ConvexError('No compatible chat models found for this account.');
    return models.slice(0, 2000);
  } catch (e) {
    if (e instanceof ConvexError) throw e;
    throw new ConvexError('Could not load models. Check the provider and try again.');
  }
}
