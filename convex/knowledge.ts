import { v } from 'convex/values';
import { query, mutation } from './_generated/server';
import { requireMember, teamAccess, requiredText, eligible, audit } from './lib/authz';
export const list = query({
  args: { orgId: v.id('organizations'), teamId: v.id('teams') },
  handler: async (ctx, a) => {
    const { member, isManager } = await teamAccess(ctx, a.orgId, a.teamId);
    const docs = await ctx.db
      .query('knowledge')
      .withIndex('by_org', (q) => q.eq('orgId', a.orgId))
      .take(100);
    return docs
      .filter((d) => !d.pending || d.authorId === member._id || (isManager && d.teamId === a.teamId))
      .filter(
        (d) =>
          d.scope === 'organization' ||
          (d.scope === 'team' && d.teamId === a.teamId) ||
          (d.scope === 'manager' && d.teamId === a.teamId && isManager) ||
          (d.scope === 'individual' && d.teamId === a.teamId && d.memberId === member._id),
      );
  },
});
export const create = mutation({
  args: {
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    scope: v.union(v.literal('organization'), v.literal('team'), v.literal('manager'), v.literal('individual')),
    memberId: v.optional(v.id('memberships')),
    title: v.string(),
    body: v.string(),
  },
  handler: async (ctx, a) => {
    const { member, isManager } = await teamAccess(ctx, a.orgId, a.teamId);
    if ((!isManager && a.scope !== 'team') || (a.scope === 'organization' && member.role !== 'owner'))
      throw new Error('Permission denied');
    await requireMember(ctx, a.orgId);
    if (a.scope === 'individual' && (!a.memberId || !(await eligible(ctx, a, a.memberId))))
      throw new Error('Invalid member');
    const id = await ctx.db.insert('knowledge', {
      orgId: a.orgId,
      teamId: a.scope === 'organization' ? undefined : a.teamId,
      scope: a.scope,
      memberId: a.scope === 'individual' ? a.memberId : undefined,
      pending: !isManager,
      version: 1,
      title: requiredText(a.title),
      body: requiredText(a.body, 16000),
      authorId: member._id,
    });
    await audit(ctx, member, isManager ? 'knowledge.created' : 'knowledge.proposed', id);
    return id;
  },
});
export const review = mutation({
  args: { id: v.id('knowledge'), approve: v.boolean() },
  handler: async (ctx, { id, approve }) => {
    const d = await ctx.db.get('knowledge', id);
    if (!d?.pending || !d.teamId || d.scope !== 'team') throw new Error('Proposal unavailable');
    const { member, isManager } = await teamAccess(ctx, d.orgId, d.teamId);
    if (!isManager) throw new Error('Manager required');
    if (approve) await ctx.db.patch('knowledge', id, { pending: false });
    else await ctx.db.delete('knowledge', id);
    await audit(ctx, member, approve ? 'knowledge.approved' : 'knowledge.rejected', id);
  },
});
