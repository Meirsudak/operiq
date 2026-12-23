import { httpRouter } from 'convex/server';
import { httpAction } from './_generated/server';
import { internal } from './_generated/api';
import { Webhook } from 'standardwebhooks';
const http = httpRouter();
// Only explicitly approved sender and recipient handles can enter the test agent.
function handleMatches(value: unknown, expected: string | undefined) {
  return typeof value === 'string' && !!expected && value.toLowerCase() === expected.trim().toLowerCase();
}
function object(x: unknown): Record<string, unknown> | null {
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
}
function str(x: unknown) {
  return typeof x === 'string' && x.length <= 256 ? x : null;
}
http.route({
  path: '/webhooks/photon',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.PHOTON_WEBHOOK_SECRET,
      projectId = process.env.PHOTON_PROJECT_ID;
    if (!secret || !projectId) return new Response('Not configured', { status: 503 });
    const len = Number(req.headers.get('content-length') || 0);
    if (len > 262144) return new Response('Too large', { status: 413 });
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > 262144) return new Response('Too large', { status: 413 });
    let payload: unknown;
    try {
      payload = new Webhook(secret).verify(bytes, {
        'webhook-id': req.headers.get('webhook-id') || '',
        'webhook-timestamp': req.headers.get('webhook-timestamp') || '',
        'webhook-signature': req.headers.get('webhook-signature') || '',
      });
    } catch {
      return new Response('Invalid signature', { status: 401 });
    }
    const event = object(payload);
    if (event?.type !== 'message.received' || event.apiVersion !== '2026-07-01')
      return new Response(null, { status: 204 });
    const msg = object(object(event.data)?.object),
      space = object(msg?.space),
      sender = object(msg?.sentBy),
      receiver = object(msg?.receivedBy),
      content = object(msg?.content);
    if (
      !msg ||
      msg.projectId !== projectId ||
      space?.kind !== 'direct' ||
      space.projectId !== projectId ||
      msg.status !== 'received' ||
      content?.type !== 'text' ||
      typeof content.text !== 'string' ||
      content.format !== 'plain' ||
      msg.platform !== 'imessage' ||
      space.platform !== 'imessage' ||
      sender?.platform !== 'imessage' ||
      receiver?.platform !== 'imessage' ||
      sender.kind !== 'human' ||
      receiver.kind !== 'agent' ||
      sender.id === receiver.id ||
      !handleMatches(sender.handle, process.env.PHOTON_TEST_SENDER) ||
      !handleMatches(receiver.handle, process.env.PHOTON_AGENT_HANDLE)
    )
      return new Response(null, { status: 204 });
    const eventId = str(event.id),
      messageId = str(msg.id),
      spaceId = str(space.id),
      peerId = str(sender?.id),
      agentId = str(receiver?.id),
      platform = str(msg.platform);
    if (!eventId || !messageId || !spaceId || !peerId || !agentId || !platform)
      return new Response(null, { status: 204 });
    await ctx.runMutation(internal.messaging.receive, {
      eventId,
      messageId,
      projectId,
      spaceId,
      peerId,
      agentId,
      platform,
      text: content.text.slice(0, 4000),
    });
    return new Response(null, { status: 204 });
  }),
});
export default http;
