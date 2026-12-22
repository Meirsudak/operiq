import { v } from 'convex/values';
import { query, mutation } from './_generated/server';
import { teamAccess, requiredText, audit } from './lib/authz';
export const list = query({
  args: { orgId: v.id('organizations'), teamId: v.id('teams') },
  handler: async (ctx, a) => {
    await teamAccess(ctx, a.orgId, a.teamId);
    return await ctx.db
      .query('projects')
      .withIndex('by_team', (q) => q.eq('teamId', a.teamId))
      .take(100);
  },
});
export const create = mutation({
  args: { orgId: v.id('organizations'), teamId: v.id('teams'), name: v.string() },
  handler: async (ctx, a) => {
    const { member, isManager } = await teamAccess(ctx, a.orgId, a.teamId);
    if (!isManager) throw new Error('Manager required');
    const id = await ctx.db.insert('projects', {
      orgId: a.orgId,
      teamId: a.teamId,
      name: requiredText(a.name),
      createdBy: member._id,
    });
    await audit(ctx, member, 'project.created', id);
    return id;
  },
});
