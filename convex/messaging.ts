import { reportFailure } from './providers/sentry';
import { allowed, notify, quiet } from './lib/notifications';
import { route } from './tasks';
import { eligible, requiredText } from './lib/authz';
import { v } from 'convex/values';
import { query, mutation, internalMutation, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { requireMember } from './lib/authz';
import { photonTransport } from './providers/photon';
import type { MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
async function digest(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('');
}
export const requestLink = mutation({
  args: { orgId: v.id('organizations'), token: v.string() },
  handler: async (ctx, { orgId, token }) => {
    const m = await requireMember(ctx, orgId);
    if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid code');
    const tokenHash = await digest(token);
    if (
      await ctx.db
        .query('linkChallenges')
        .withIndex('by_hash', (q) => q.eq('tokenHash', tokenHash))
        .unique()
    )
      throw new Error('Code already exists');
    await ctx.db.insert('linkChallenges', {
      orgId,
      memberId: m._id,
      tokenHash,
      expiresAt: Date.now() + 10 * 60000,
      consumed: false,
    });
  },
});
export const links = query({
  args: { orgId: v.id('organizations') },
  handler: async (ctx, { orgId }) => {
    const m = await requireMember(ctx, orgId);
    return (
      await ctx.db
        .query('channelLinks')
        .withIndex('by_member', (q) => q.eq('memberId', m._id))
        .order('desc')
        .take(20)
    )
      .filter((l) => l.orgId === orgId)
      .map((l) => ({
        id: l._id,
        platform: l.platform,
        active: l.active,
        eligible:
          l.active &&
          l.platform === 'imessage' &&
          !!l.generation &&
          l.projectId === process.env.PHOTON_PROJECT_ID &&
          allowed(l.sender, l.recipient),
      }));
  },
});
export const unlink = mutation({
  args: { orgId: v.id('organizations'), linkId: v.id('channelLinks') },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx, a.orgId);
    const l = await ctx.db.get('channelLinks', a.linkId);
    if (!l || l.memberId !== m._id || l.orgId !== a.orgId) throw new Error('Access denied');
    await ctx.db.patch('channelLinks', l._id, { active: false });
  },
});
export const history = query({
  args: { orgId: v.id('organizations') },
  handler: async (ctx, { orgId }) => {
    const m = await requireMember(ctx, orgId);
    return (
      await ctx.db
        .query('messages')
        .withIndex('by_member', (q) => q.eq('memberId', m._id))
        .order('desc')
        .take(100)
    )
      .filter((x) => x.orgId === orgId)
      .reverse()
      .map(({ _id, body, role, createdAt, delivery, attachment }) => ({
        _id,
        body,
        role,
        createdAt,
        delivery,
        voice: !!attachment,
      }));
  },
});
async function queue(
  ctx: MutationCtx,
  linkId: Id<'channelLinks'>,
  generation: string,
  body: string,
  parentMessageId: string,
) {
  const id = await ctx.db.insert('outbound', {
    linkId,
    generation,
    body,
    parentMessageId,
    state: 'queued',
    createdAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.messaging.deliver, { id });
}
export const receive = internalMutation({
  args: {
    parentMessageId: v.optional(v.string()),
    attachment: v.optional(v.string()),
    sender: v.optional(v.string()),
    recipient: v.optional(v.string()),
    eventId: v.string(),
    messageId: v.string(),
    projectId: v.string(),
    spaceId: v.string(),
    peerId: v.string(),
    agentId: v.string(),
    platform: v.string(),
    text: v.string(),
  },
  handler: async (ctx, a) => {
    if (
      (await ctx.db
        .query('photonEvents')
        .withIndex('by_event', (q) => q.eq('eventId', a.eventId))
        .unique()) ||
      (await ctx.db
        .query('photonEvents')
        .withIndex('by_message', (q) => q.eq('messageId', a.messageId))
        .unique())
    )
      return 'duplicate';
    await ctx.db.insert('photonEvents', { eventId: a.eventId, messageId: a.messageId, receivedAt: Date.now() });
    const old = await ctx.db
      .query('channelLinks')
      .withIndex('by_space', (q) => q.eq('projectId', a.projectId).eq('spaceId', a.spaceId))
      .unique();
    if (old?.active && (old.peerId !== a.peerId || old.agentId !== a.agentId)) return 'mismatch';
    const command = /^LINK ([a-f0-9]{64})$/i.exec(a.text.trim());
    if (command && !a.attachment) {
      const tokenHash = await digest(command[1].toLowerCase());
      const challenge = await ctx.db
        .query('linkChallenges')
        .withIndex('by_hash', (q) => q.eq('tokenHash', tokenHash))
        .unique();
      if (!challenge || challenge.consumed || challenge.expiresAt < Date.now()) return 'invalid_link';
      const m = await ctx.db.get('memberships', challenge.memberId);
      if (!m?.active || m.orgId !== challenge.orgId || (old?.active && old.memberId !== m._id)) return 'invalid_link';
      const fields = {
        orgId: m.orgId,
        memberId: m._id,
        projectId: a.projectId,
        spaceId: a.spaceId,
        peerId: a.peerId,
        agentId: a.agentId,
        platform: a.platform,
        generation: a.messageId,
        sender: a.sender,
        recipient: a.recipient,
        active: true,
      };
      let id: Id<'channelLinks'>;
      if (old) {
        await ctx.db.patch('channelLinks', old._id, fields);
        id = old._id;
      } else {
        id = await ctx.db.insert('channelLinks', fields);
      }
      await ctx.db.patch('linkChallenges', challenge._id, { consumed: true });
      await queue(
        ctx,
        id,
        a.messageId,
        'Operiq connected. Reply STOP to unlink. Review messages and voice notes in your private inbox.',
        a.messageId,
      );
      return 'linked';
    }
    if (!old?.active) return 'unlinked';
    const m = await ctx.db.get('memberships', old.memberId);
    if (!m?.active || m.orgId !== old.orgId) return 'unlinked';
    if (a.text.trim().toUpperCase() === 'STOP') {
      await ctx.db.patch('channelLinks', old._id, { active: false });
      return 'unlinked';
    }
    if (/^LINK\b/i.test(a.text.trim())) return 'invalid_link';
    await ctx.db.insert('messages', {
      attachment: a.attachment,
      link: old._id,
      generation: old.generation,
      orgId: old.orgId,
      memberId: old.memberId,
      role: 'user',
      body: a.text.slice(0, 4000),
      createdAt: Date.now(),
      source: 'photon',
    });
    if (!a.attachment && process.env.PHOTON_TASKS_ENABLED === 'true') {
      // A quoted task is valid only for this exact opt-in and recipient.
      let quotedCode: string | null | undefined;
      if (a.parentMessageId) {
        const parent = await ctx.db
          .query('outbound')
          .withIndex('by_provider', (q) => q.eq('linkId', old._id).eq('providerId', a.parentMessageId))
          .unique();
        const task =
          parent?.state === 'sent' && parent.generation === old.generation && parent.memberId === m._id && parent.taskId
            ? await ctx.db.get('tasks', parent.taskId)
            : null;
        quotedCode = task?.orgId === m.orgId ? (task.code ?? null) : null;
      }
      const response = await route(ctx, m, a.text, quotedCode);
      if (response) await notify(ctx, m._id, response, undefined, 'reply', { link: old, parent: a.messageId });
    }
    return 'received';
  },
});
export const beginSend = internalMutation({
  args: { id: v.id('outbound') },
  handler: async (ctx, { id }) => {
    const o = await ctx.db.get('outbound', id);
    if (!o || o.state !== 'queued') return null;
    const l = await ctx.db.get('channelLinks', o.linkId);
    const m = l ? await ctx.db.get('memberships', l.memberId) : null;
    const task = o.taskId ? await ctx.db.get('tasks', o.taskId) : null;
    const team = task ? await ctx.db.get('teams', task.teamId) : null;
    if (
      !l?.active ||
      !m?.active ||
      m.orgId !== l.orgId ||
      !o.generation ||
      o.generation !== l.generation ||
      !allowed(l.sender, l.recipient) ||
      (o.memberId && m._id !== o.memberId) ||
      (o.taskId &&
        (!task ||
          !team ||
          !(await eligible(ctx, task, m._id)) ||
          (o.purpose === 'reminder'
            ? team.reminders === false ||
              task.assigneeId !== m._id ||
              !['assigned', 'in_progress', 'blocked'].includes(task.status)
            : task.status === 'offered'
              ? (
                  await ctx.db
                    .query('offers')
                    .withIndex('by_task_member', (q) => q.eq('taskId', task._id).eq('memberId', m._id))
                    .unique()
                )?.state !== 'pending'
              : task.mode !== 'mandatory' || task.status !== 'assigned' || task.assigneeId !== m._id)))
    ) {
      if (o.message) await ctx.db.patch('messages', o.message, { delivery: 'cancelled' });

      await ctx.db.patch('outbound', id, { state: 'failed' });
      return null;
    }
    if (task && quiet(m, Date.now())) {
      await ctx.scheduler.runAfter(900000, internal.messaging.deliver, { id });
      return null;
    }
    await ctx.db.patch('outbound', id, { state: 'sending' });
    return { o, l };
  },
});
export const finishSend = internalMutation({
  args: { id: v.id('outbound'), ok: v.boolean(), providerId: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const o = await ctx.db.get('outbound', a.id);
    if (o?.state !== 'sending') return;
    if (o.message) await ctx.db.patch('messages', o.message, { delivery: a.ok ? 'accepted by Photon' : 'send failed' });
    await ctx.db.patch('outbound', a.id, { state: a.ok ? 'sent' : 'failed', providerId: a.providerId });
  },
});
export const deliver = internalAction({
  args: { id: v.id('outbound') },
  handler: async (ctx, { id }) => {
    const job = await ctx.runMutation(internal.messaging.beginSend, { id });
    if (!job) return;
    if (
      (job.o.purpose ? process.env.PHOTON_TASKS_ENABLED : process.env.PHOTON_AUTO_REPLY_ENABLED) !== 'true' ||
      job.l.platform !== 'imessage'
    ) {
      await ctx.runMutation(internal.messaging.finishSend, { id, ok: false });
      return;
    }
    const transport = photonTransport({
      apiKey: process.env.PHOTON_API_KEY || '',
      projectId: process.env.PHOTON_PROJECT_ID || '',
    });
    const result = await transport.sendText({
      projectId: job.l.projectId,
      spaceId: job.l.spaceId,
      senderId: job.l.agentId,
      body: job.o.body,
      parentMessageId: job.o.parentMessageId,
      idempotencyKey: 'operiq:' + id,
    });
    await ctx.runMutation(internal.messaging.finishSend, {
      id,
      ok: result.ok,
      providerId: result.ok ? result.providerId : undefined,
    });
    if (!result.ok) await reportFailure('photon');
  },
});
export const preferences = mutation({
  args: { orgId: v.id('organizations'), timezone: v.string(), quietStart: v.number(), quietEnd: v.number() },
  handler: async (ctx, { orgId, ...prefs }) => {
    const m = await requireMember(ctx, orgId);
    if (
      ![prefs.quietStart, prefs.quietEnd].every((x) => Number.isInteger(x) && x >= 0 && x < 24) ||
      prefs.quietStart === prefs.quietEnd
    )
      throw new Error('Choose distinct hours from 0 to 23');
    quiet(prefs, Date.now());
    await ctx.db.patch('memberships', m._id, prefs);
  },
});
export const write = mutation({
  args: { orgId: v.id('organizations'), text: v.string() },
  handler: async (ctx, { orgId, text }) => {
    const m = await requireMember(ctx, orgId);
    const body = requiredText(text, 2000);
    if (/^LINK\b/i.test(body)) throw new Error('Send link codes only to the assigned Photon line');
    await ctx.db.insert('messages', {
      orgId,
      memberId: m._id,
      role: 'user',
      body,
      source: 'web',
      createdAt: Date.now(),
    });
    const answer = await route(ctx, m, body);
    await notify(
      ctx,
      m._id,
      answer ?? 'Saved privately. Choose “Use in task” to review and assign this request.',
      undefined,
      'internal',
    );
  },
});
