import { v } from 'convex/values';
import { internal } from './_generated/api';
import { action, internalMutation, query, type QueryCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { requireMember, audit } from './lib/authz';
import { authorize, checkCalendar, disconnect, calendarConfigured, type Busy } from './providers/composio';
import { reportingEnabled, reportFailure } from './providers/sentry';

const scope = { orgId: v.id('organizations') };
const operation = v.union(v.literal('connect'), v.literal('check'), v.literal('disconnect'), v.literal('test'));
async function context(ctx: QueryCtx, orgId: Id<'organizations'>) {
  const member = await requireMember(ctx, orgId);
  const link = await ctx.db
    .query('calendarLinks')
    .withIndex('by_member', (q) => q.eq('memberId', member._id))
    .unique();
  if (link && link.orgId !== orgId) throw new Error('Access denied');
  return { member, link, user: orgId + ':' + member._id };
}

export const status = query({
  args: scope,
  handler: async (ctx, { orgId }) => {
    const { link, member } = await context(ctx, orgId);
    return {
      calendar: calendarConfigured(),
      linked: !!link,
      verifiedAt: link?.verifiedAt,
      monitoring: reportingEnabled(),
      owner: member.role === 'owner',
    };
  },
});

export const reserve = internalMutation({
  args: { ...scope, operation },
  handler: async (ctx, { orgId, operation }) => {
    const { member, link, user } = await context(ctx, orgId);
    const test = operation === 'test';
    if (test && member.role !== 'owner') throw new Error('Owner required');
    if (test ? !reportingEnabled() : !calendarConfigured()) throw new Error('Integration is not configured');
    if (!test && (operation === 'connect') === !!link) throw new Error('Connection changed. Refresh Settings.');
    const minute = Math.floor(Date.now() / 60000);
    const limits: [string, number, number][] = test
      ? [
          ['sentry:test', minute, 1],
          ['sentry:daily', Math.floor(minute / 1440), 10],
        ]
      : [['calendar:' + member.userId, minute, 6]];
    if (!test && operation !== 'disconnect') limits.push(['calendar:daily', Math.floor(minute / 1440), 100]);
    for (const [key, bucket, max] of limits) {
      const row = await ctx.db
        .query('aiRateLimits')
        .withIndex('by_key', (q) => q.eq('key', key))
        .unique();
      const count = row?.bucket === bucket ? row.count + 1 : 1;
      if (count > max) throw new Error('Integration request limit reached');
      if (row) await ctx.db.patch('aiRateLimits', row._id, { bucket, count });
      else await ctx.db.insert('aiRateLimits', { key, bucket, count });
    }
    return { user, account: link?.account };
  },
});

export const finish = internalMutation({
  args: {
    ...scope,
    user: v.string(),
    account: v.string(),
    result: v.union(v.literal('connect'), v.literal('disconnect'), v.literal('verified'), v.literal('unverified')),
  },
  handler: async (ctx, a) => {
    const { member, link, user } = await context(ctx, a.orgId);
    if (user !== a.user || (a.result === 'connect' ? !!link : link?.account !== a.account))
      throw new Error('Connection changed');
    if (a.result === 'connect')
      await ctx.db.insert('calendarLinks', { orgId: a.orgId, memberId: member._id, account: a.account });
    else if (a.result === 'disconnect') await ctx.db.delete('calendarLinks', link!._id);
    else
      await ctx.db.patch('calendarLinks', link!._id, { verifiedAt: a.result === 'verified' ? Date.now() : undefined });
    await audit(ctx, member, 'calendar.' + a.result, member._id);
  },
});

type Outcome = { url?: string; busy?: Busy[]; message: string; disconnected?: boolean };
export const run = action({
  args: { ...scope, operation },
  handler: async (ctx, args): Promise<Outcome> => {
    const { orgId, operation } = args;
    const { user, account } = await ctx.runMutation(internal.integrations.reserve, args);
    if (operation === 'test')
      return {
        message: (await reportFailure('synthetic'))
          ? 'Sentry accepted the test event.'
          : 'Sentry did not confirm the test event.',
      };
    try {
      if (operation === 'connect') {
        const link = await authorize(user);
        await ctx.runMutation(internal.integrations.finish, { orgId, user, account: link.account, result: 'connect' });
        return { url: link.url, message: 'Choose Authorize Google Calendar, then return here to check availability.' };
      }
      if (!account) throw new Error('Missing connection');
      if (operation === 'disconnect') {
        await disconnect(account);
        await ctx.runMutation(internal.integrations.finish, { orgId, user, account, result: 'disconnect' });
        return { disconnected: true, message: 'Calendar disconnected.' };
      }
      const busy = await checkCalendar({ account, user });
      await ctx.runMutation(internal.integrations.finish, {
        orgId,
        user,
        account,
        result: busy ? 'verified' : 'unverified',
      });
      return busy
        ? { busy, message: busy.length ? 'Busy in the next 24 hours' : 'No busy times in the next 24 hours.' }
        : { message: 'Authorization incomplete. Finish connecting or disconnect and start again.' };
    } catch {
      await reportFailure('calendar');
      return { message: 'Calendar request failed. Check your authorization and try again.' };
    }
  },
});
