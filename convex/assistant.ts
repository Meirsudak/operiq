import { listModels, checkKey, validModel } from './providers/catalog';
import { reportFailure } from './providers/sentry';
import { ConvexError, v } from 'convex/values';
import { action, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { teamAccess, requiredText } from './lib/authz';
import { DraftFailure, generateTaskDraft, type TaskDraft, type DraftConfig } from './providers/taskDraft';

const scope = { orgId: v.id('organizations'), teamId: v.id('teams') };

const personalKey = {
  provider: v.union(v.literal('openai'), v.literal('openrouter'), v.literal('gemini')),
  apiKey: v.string(),
};

// Keep raw keys in the action only. Never pass them to database functions.
export const models = action({
  args: { ...scope, ...personalKey },
  handler: async (ctx, { orgId, teamId, provider, apiKey }): Promise<string[]> => {
    await ctx.runMutation(internal.assistant.reserveDraft, { orgId, teamId, usage: 'catalog' });
    return listModels(provider, apiKey);
  },
});

// Transactional, deployment-wide and per-member limits. Failed model calls
// count against the limits too; there are no automatic retries.
export const reserveDraft = internalMutation({
  args: { ...scope, usage: v.optional(v.union(v.literal('catalog'), v.literal('personal'))) },
  handler: async (ctx, args): Promise<{ instructions: string }> => {
    const { member, team, isManager } = await teamAccess(ctx, args.orgId, args.teamId);
    if (!isManager && !team.employeeCreate) throw new Error('Task creation denied');
    const now = Date.now();
    const gemini = process.env.OPERIQ_AI_PROVIDER === 'gemini';
    const quotas = args.usage
      ? [{ key: args.usage + ':' + member.userId, bucket: Math.floor(now / 60000), max: 5 }]
      : [
          ...(gemini ? [{ key: 'gemini:minute', bucket: Math.floor(now / 60000), max: 5 }] : []),
          { key: 'workspace:' + args.orgId, bucket: Math.floor(now / 86400000), max: 50 },
          { key: 'deployment', bucket: Math.floor(now / 86400000), max: gemini ? 20 : 100 },
          { key: 'member:' + member.userId, bucket: Math.floor(now / 60000), max: 5 },
        ];
    for (const quota of quotas) {
      const prior = await ctx.db
        .query('aiRateLimits')
        .withIndex('by_key', (q) => q.eq('key', quota.key))
        .unique();
      const count = prior?.bucket === quota.bucket ? prior.count : 0;
      if (count >= quota.max)
        throw new ConvexError(
          quota.bucket === Math.floor(now / 60000)
            ? 'AI usage limit reached. Wait a minute or enter the task manually.'
            : 'Daily AI usage limit reached. Enter the task manually.',
        );
      if (prior) await ctx.db.patch('aiRateLimits', prior._id, { bucket: quota.bucket, count: count + 1 });
      else await ctx.db.insert('aiRateLimits', { key: quota.key, bucket: quota.bucket, count: count + 1 });
    }
    return { instructions: args.usage ? '' : team.instructions.slice(0, 2000) };
  },
});

export const draftTask = action({
  args: {
    ...scope,
    timezone: v.optional(v.string()),
    request: v.string(),
    personal: v.optional(v.object({ ...personalKey, model: v.string() })),
  },
  handler: async (ctx, { orgId, teamId, request, timezone, personal }): Promise<TaskDraft> => {
    if (!(await ctx.auth.getUserIdentity())) throw new Error('Sign in required');
    const text = requiredText(request, 2000);
    let config: DraftConfig;
    if (personal) {
      checkKey(personal.apiKey, personal.provider);
      if (!validModel(personal.model)) throw new ConvexError('Select a valid model.');
      config = personal;
    } else {
      const provider = process.env.OPERIQ_AI_PROVIDER;
      const model = process.env.OPERIQ_AI_MODEL;
      const apiKey = process.env.OPERIQ_AI_API_KEY;
      if ((provider !== 'openai' && provider !== 'gemini') || !model || !apiKey)
        throw new Error('AI drafting is not configured for this deployment');
      config = { provider, model, apiKey };
    }
    const { instructions } = await ctx.runMutation(internal.assistant.reserveDraft, {
      orgId,
      teamId,
      usage: personal ? 'personal' : undefined,
    });
    // The model never gets database credentials, member IDs, or callable tools.
    // Its output is a draft only; tasks.create rechecks permissions on submission.
    try {
      return await generateTaskDraft(
        config,
        text,
        instructions +
          '\nCurrent time: ' +
          new Date().toISOString() +
          ' Local timezone: ' +
          (timezone ?? 'UTC').slice(0, 80),
      );
    } catch (error) {
      const failure = error instanceof DraftFailure ? error : new DraftFailure('unavailable');
      await reportFailure(`draft.${failure.reason}`);
      throw new ConvexError(failure.message);
    }
  },
});

import { query } from './_generated/server';
import { allowed } from './lib/notifications';
import { requireMember } from './lib/authz';
import { downloadVoice, transcribe, validateAudio } from './providers/voice';

export const services = query({
  args: { orgId: v.id('organizations') },
  handler: async (ctx, { orgId }) => {
    await requireMember(ctx, orgId);
    const e = process.env;
    return {
      ai: !!(e.OPERIQ_AI_MODEL && e.OPERIQ_AI_API_KEY && ['openai', 'gemini'].includes(e.OPERIQ_AI_PROVIDER ?? '')),
      voice: !!e.ASSEMBLYAI_API_KEY,
      photon: !!(
        e.PHOTON_PROJECT_ID &&
        e.PHOTON_WEBHOOK_SECRET &&
        e.PHOTON_API_KEY &&
        e.PHOTON_TEST_SENDER &&
        e.PHOTON_AGENT_HANDLE
      ),
      second:
        !!e.PHOTON_SECOND_SENDER?.trim() &&
        !!(e.PHOTON_SECOND_AGENT_HANDLE || e.PHOTON_AGENT_HANDLE)?.trim() &&
        e.PHOTON_SECOND_SENDER.trim().toLowerCase() !== e.PHOTON_TEST_SENDER?.trim().toLowerCase(),
      acknowledgement: e.PHOTON_AUTO_REPLY_ENABLED === 'true',
      tasks: e.PHOTON_TASKS_ENABLED === 'true',
    };
  },
});
export const reserveVoice = internalMutation({
  args: { ...scope, message: v.optional(v.id('messages')) },
  handler: async (ctx, { orgId, teamId, message }): Promise<string | null> => {
    const { member, team, isManager } = await teamAccess(ctx, orgId, teamId);
    if (!isManager && !team.employeeCreate) throw new Error('Task creation denied');
    let attachment = null;
    if (message) {
      const note = await ctx.db.get('messages', message);
      const link = note?.link ? await ctx.db.get('channelLinks', note.link) : null;
      if (
        !note?.attachment ||
        note.orgId !== orgId ||
        note.memberId !== member._id ||
        !link?.active ||
        !allowed(link.sender, link.recipient) ||
        link.orgId !== orgId ||
        link.memberId !== member._id ||
        link.generation !== note.generation ||
        link.projectId !== process.env.PHOTON_PROJECT_ID
      )
        throw new Error('Voice note unavailable');
      attachment = note.attachment;
    }
    const now = Date.now();
    for (const [key, bucket, max] of [
      ['audio', Math.floor(now / 86400000), 30],
      ['audio:' + orgId, Math.floor(now / 86400000), 15],
      ['audio:' + member.userId, Math.floor(now / 60000), 1],
    ] as const) {
      const row = await ctx.db
        .query('aiRateLimits')
        .withIndex('by_key', (q) => q.eq('key', key))
        .unique();
      const count = row?.bucket === bucket ? row.count : 0;
      if (count >= max) throw new Error('Voice limit reached. Type the request instead.');
      if (row) await ctx.db.patch('aiRateLimits', row._id, { bucket, count: count + 1 });
      else await ctx.db.insert('aiRateLimits', { key, bucket, count: 1 });
    }
    return attachment;
  },
});
export const voice = action({
  args: { ...scope, input: v.union(v.object({ audio: v.bytes() }), v.object({ message: v.id('messages') })) },
  handler: async (ctx, { orgId, teamId, input }): Promise<string> => {
    const key = process.env.ASSEMBLYAI_API_KEY;
    if (!key) throw new Error('Voice transcription is disabled');
    if ('audio' in input) validateAudio(input.audio);
    const attachment = await ctx.runMutation(internal.assistant.reserveVoice, {
      orgId,
      teamId,
      message: 'message' in input ? input.message : undefined,
    });
    try {
      const audio =
        'audio' in input
          ? input.audio
          : await downloadVoice(process.env.PHOTON_PROJECT_ID!, attachment!, process.env.PHOTON_API_KEY ?? '');
      return await transcribe(key, audio);
    } catch {
      await reportFailure('voice');
      throw new Error('Could not transcribe this voice note. Type your request or try a shorter recording.');
    }
  },
});
