import type { MessagingTransport } from './messaging';

export function photonTransport(config: { apiKey: string; projectId: string }): MessagingTransport {
  return {
    async sendText(message) {
      if (!config.apiKey || !config.projectId || message.projectId !== config.projectId) return { ok: false };
      try {
        const response = await fetch(
          'https://api.photon.codes/v1/projects/' + encodeURIComponent(config.projectId) + '/messages',
          {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(20000),
            headers: {
              'Authorization': 'Bearer ' + config.apiKey,
              'Content-Type': 'application/json',
              'Photon-Version': '2026-07-01',
              'Idempotency-Key': message.idempotencyKey,
            },
            body: JSON.stringify({
              spaceId: message.spaceId,
              senderId: message.senderId,
              parentMessageId: message.parentMessageId,
              content: { type: 'text', format: 'plain', text: message.body },
            }),
          },
        );
        if (!response.ok) return { ok: false };
        const payload = (await response.json()) as { id?: unknown };
        return { ok: true, providerId: typeof payload.id === 'string' ? payload.id : undefined };
      } catch {
        return { ok: false };
      }
    },
  };
}
