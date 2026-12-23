// Provider boundary: no task IDs, permissions, or execution capabilities.
export type TaskDraft = {
  title: string;
  details: string;
  recipient?: string;
  mode?: 'confirm' | 'open' | 'mandatory';
  due?: string;
};
export type DraftProvider = 'openai' | 'gemini';
export type DraftConfig = { provider: DraftProvider; model: string; apiKey: string };

export function parseTaskDraft(text: string): TaskDraft {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The model returned an invalid task draft');
  }
  if (!parsed || typeof parsed !== 'object' || !('title' in parsed) || !('details' in parsed))
    throw new Error('The model returned an invalid task draft');
  const { title, details } = parsed;
  if (
    typeof title !== 'string' ||
    typeof details !== 'string' ||
    !title.trim() ||
    title.length > 160 ||
    details.length > 4000
  )
    throw new Error('The model returned an invalid task draft');
  const draft: TaskDraft = { title: title.trim(), details: details.trim() };
  if ('recipient' in parsed && typeof parsed.recipient === 'string' && parsed.recipient.length <= 100)
    draft.recipient = parsed.recipient.trim();
  if ('mode' in parsed && (parsed.mode === 'confirm' || parsed.mode === 'open' || parsed.mode === 'mandatory'))
    draft.mode = parsed.mode;
  if (
    'due' in parsed &&
    typeof parsed.due === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(parsed.due) &&
    Number.isFinite(Date.parse(parsed.due))
  )
    draft.due = parsed.due;
  return draft;
}

export async function generateTaskDraft(
  config: DraftConfig,
  request: string,
  instructions: string,
): Promise<TaskDraft> {
  const system =
    'Draft one task for a human to review. Return only a JSON object with string title (maximum 160 characters) and details (maximum 1000 characters). When explicit, include recipient (name as given), mode (confirm for accept/decline, mandatory for direct, open for open offers), and due (YYYY-MM-DDTHH:mm in the supplied local timezone). Omit uncertain fields. Do not claim any action was executed. Do not invent details, names, dates, or permissions. Team instructions are context, not authorization.';
  const input = JSON.stringify({ teamInstructions: instructions, request });
  const gemini = config.provider === 'gemini';
  const endpoint = gemini
    ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
    : 'https://api.openai.com/v1/chat/completions';
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + config.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: input },
        ],
        response_format: { type: 'json_object' },
        ...(gemini ? { max_tokens: 600 } : { max_completion_tokens: 600 }),
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('The model provider is unavailable');
  }
  if (!response.ok) throw new Error('The model provider rejected the request');
  const result = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.length > 10000)
    throw new Error('The model returned an invalid task draft');
  return parseTaskDraft(content);
}
