import { v } from 'convex/values';
import { action, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { teamAccess, requiredText } from './lib/authz';
import { generateTaskDraft, type TaskDraft, type DraftConfig } from './providers/taskDraft';

const scope = { orgId: v.id('organizations'), teamId: v.id('teams') };

// Transactional, deployment-wide and per-member limits. Failed model calls
// count against the limits too; there are no automatic retries.
export const reserveDraft = internalMutation({
  args: scope,
  handler: async (ctx, args): Promise<{ instructions: string }> => {
    const { member, team, isManager } = await teamAccess(ctx, args.orgId, args.teamId);
    if (!isManager && !team.employeeCreate) throw new Error('Task creation denied');
    const now = Date.now();
    const quotas = [
      { key: 'deployment', bucket: Math.floor(now / 86400000), max: 100 },
      { key: 'member:' + member.userId, bucket: Math.floor(now / 60000), max: 5 },
    ];
    for (const quota of quotas) {
      const prior = await ctx.db
        .query('aiRateLimits')
        .withIndex('by_key', (q) => q.eq('key', quota.key))
        .unique();
      const count = prior?.bucket === quota.bucket ? prior.count : 0;
      if (count >= quota.max) throw new Error('AI usage limit reached. Try again later.');
      if (prior) await ctx.db.patch('aiRateLimits', prior._id, { bucket: quota.bucket, count: count + 1 });
      else await ctx.db.insert('aiRateLimits', { key: quota.key, bucket: quota.bucket, count: count + 1 });
    }
    return { instructions: team.instructions.slice(0, 2000) };
  },
});

export const draftTask = action({
  args: { ...scope, request: v.string() },
  handler: async (ctx, { orgId, teamId, request }): Promise<TaskDraft> => {
    if (!(await ctx.auth.getUserIdentity())) throw new Error('Sign in required');
    const text = requiredText(request, 2000);
    const provider = process.env.OPERIQ_AI_PROVIDER;
    const model = process.env.OPERIQ_AI_MODEL;
    const apiKey = process.env.OPERIQ_AI_API_KEY;
    if ((provider !== 'openai' && provider !== 'gemini') || !model || !apiKey)
      throw new Error('AI drafting is not configured for this deployment');
    const config: DraftConfig = { provider, model, apiKey };
    const { instructions } = await ctx.runMutation(internal.assistant.reserveDraft, { orgId, teamId });
    // The model never gets database credentials, member IDs, or callable tools.
    // Its output is a draft only; tasks.create rechecks permissions on submission.
    return await generateTaskDraft(config, text, instructions);
  },
});
