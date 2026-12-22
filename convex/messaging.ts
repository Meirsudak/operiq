import { v } from 'convex/values';
import { query, mutation, internalMutation, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { requireMember } from './lib/authz';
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
        .take(20)
    )
      .filter((l) => l.orgId === orgId)
      .map((l) => ({ id: l._id, platform: l.platform, active: l.active }));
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
      .reverse();
  },
});
async function queue(ctx: MutationCtx, linkId: Id<'channelLinks'>, body: string) {
  const id = await ctx.db.insert('outbound', { linkId, body, state: 'queued', createdAt: Date.now() });
  await ctx.scheduler.runAfter(0, internal.messaging.deliver, { id });
}
export const receive = internalMutation({
  args: {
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
    if (command) {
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
        'Operiq connected. You can unlink in your dashboard or reply STOP. AI task processing is not enabled yet.',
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
    await ctx.db.insert('messages', {
      orgId: old.orgId,
      memberId: old.memberId,
      role: 'user',
      body: a.text.slice(0, 4000),
      createdAt: Date.now(),
      source: 'photon',
    });
    // Deliberately no model call until credentials, policy execution, and limits are in place.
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
    if (!l?.active || !m?.active || m.orgId !== l.orgId) {
      await ctx.db.patch('outbound', id, { state: 'failed' });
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
    await ctx.db.patch('outbound', a.id, { state: a.ok ? 'sent' : 'failed', providerId: a.providerId });
  },
});
export const deliver = internalAction({
  args: { id: v.id('outbound') },
  handler: async (ctx, { id }) => {
    const job = await ctx.runMutation(internal.messaging.beginSend, { id });
    if (!job) return;
    const key = process.env.PHOTON_API_KEY,
      projectId = process.env.PHOTON_PROJECT_ID;
    if (!key || !projectId || projectId !== job.l.projectId) {
      await ctx.runMutation(internal.messaging.finishSend, { id, ok: false });
      return;
    }
    try {
      const r = await fetch('https://api.photon.codes/v1/projects/' + encodeURIComponent(projectId) + '/messages', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + key,
          'Content-Type': 'application/json',
          'Photon-Version': '2026-07-01',
          'Idempotency-Key': 'operiq-' + id,
        },
        body: JSON.stringify({
          spaceId: job.l.spaceId,
          senderId: job.l.agentId,
          content: { type: 'text', format: 'plain', text: job.o.body },
        }),
      });
      if (!r.ok) {
        await ctx.runMutation(internal.messaging.finishSend, { id, ok: false });
        return;
      }
      const payload = (await r.json()) as { id?: unknown };
      await ctx.runMutation(internal.messaging.finishSend, {
        id,
        ok: true,
        providerId: typeof payload.id === 'string' ? payload.id : undefined,
      });
    } catch {
      await ctx.runMutation(internal.messaging.finishSend, { id, ok: false });
    }
  },
});
