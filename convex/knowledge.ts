import { v } from 'convex/values';
import { query, mutation } from './_generated/server';
import { requireMember, teamAccess, requiredText, audit } from './lib/authz';
export const list = query({
  args: { orgId: v.id('organizations'), teamId: v.id('teams') },
  handler: async (ctx, a) => {
    const { member, isManager } = await teamAccess(ctx, a.orgId, a.teamId);
    const docs = await ctx.db
      .query('knowledge')
      .withIndex('by_org', (q) => q.eq('orgId', a.orgId))
      .take(100);
    return docs.filter(
      (d) =>
        d.scope === 'organization' ||
        (d.scope === 'team' && d.teamId === a.teamId) ||
        (d.scope === 'manager' && d.teamId === a.teamId && isManager) ||
        (d.scope === 'individual' && d.memberId === member._id),
    );
  },
});
export const create = mutation({
  args: {
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    scope: v.union(v.literal('organization'), v.literal('team'), v.literal('manager')),
    title: v.string(),
    body: v.string(),
  },
  handler: async (ctx, a) => {
    const { member, isManager } = await teamAccess(ctx, a.orgId, a.teamId);
    if (!isManager || (a.scope === 'organization' && member.role !== 'owner')) throw new Error('Permission denied');
    await requireMember(ctx, a.orgId);
    const id = await ctx.db.insert('knowledge', {
      orgId: a.orgId,
      teamId: a.scope === 'organization' ? undefined : a.teamId,
      scope: a.scope,
      title: requiredText(a.title),
      body: requiredText(a.body, 16000),
      authorId: member._id,
    });
    await audit(ctx, member, 'knowledge.created', id);
    return id;
  },
});
