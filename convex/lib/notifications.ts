import type { MutationCtx } from '../_generated/server';
import type { Doc, Id } from '../_generated/dataModel';
import { internal } from '../_generated/api';

export function allowed(sender?: string, recipient?: string) {
  const match = (a?: string, b?: string) => !!a?.trim() && a.trim().toLowerCase() === b?.trim().toLowerCase();
  return (
    (match(sender, process.env.PHOTON_TEST_SENDER) && match(recipient, process.env.PHOTON_AGENT_HANDLE)) ||
    (match(sender, process.env.PHOTON_SECOND_SENDER) &&
      match(recipient, process.env.PHOTON_SECOND_AGENT_HANDLE || process.env.PHOTON_AGENT_HANDLE))
  );
}
export function quiet(member: Pick<Doc<'memberships'>, 'timezone' | 'quietStart' | 'quietEnd'>, now: number) {
  const start = member.quietStart ?? 22,
    end = member.quietEnd ?? 8;
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: member.timezone ?? 'UTC', hour: '2-digit', hourCycle: 'h23' }).format(
      now,
    ),
  );
  return start > end ? hour >= start || hour < end : hour >= start && hour < end;
}
export async function notify(
  ctx: MutationCtx,
  memberId: Id<'memberships'>,
  body: string,
  task?: Doc<'tasks'>,
  purpose = 'assignment',
  reply?: { link: Doc<'channelLinks'>; parent: string },
) {
  const m = await ctx.db.get('memberships', memberId);
  if (!m?.active || (task && task.orgId !== m.orgId)) return;
  const message = await ctx.db.insert('messages', {
    orgId: m.orgId,
    memberId,
    role: 'assistant',
    body,
    source: 'web',
    createdAt: Date.now(),
  });
  if (purpose === 'internal' || process.env.PHOTON_TASKS_ENABLED !== 'true' || (!m.timezone && !reply)) return;
  const link =
    reply?.link ??
    (await ctx.db
      .query('channelLinks')
      .withIndex('by_member', (q) => q.eq('memberId', memberId))
      .filter((q) => q.eq(q.field('active'), true))
      .order('desc')
      .first());
  if (!link?.active || link.orgId !== m.orgId || !allowed(link.sender, link.recipient)) return;
  const recent = await ctx.db
    .query('outbound')
    .withIndex('by_link', (q) => q.eq('linkId', link._id))
    .order('desc')
    .take(10);
  if (recent.length === 10 && recent[9].createdAt > Date.now() - 60000) {
    await ctx.db.patch('messages', message, { delivery: 'rate limited' });
    return;
  }
  const id = await ctx.db.insert('outbound', {
    linkId: link._id,
    generation: link.generation,
    memberId,
    body,
    message,
    taskId: task?._id,
    purpose,
    parentMessageId: reply?.parent,
    state: 'queued',
    createdAt: Date.now(),
  });
  await ctx.db.patch('messages', message, { delivery: 'queued' });
  await ctx.scheduler.runAfter(0, internal.messaging.deliver, { id });
}
