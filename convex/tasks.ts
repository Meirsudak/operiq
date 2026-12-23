import { v } from 'convex/values';
import { internal } from './_generated/api';
import { notify, quiet } from './lib/notifications';
import { query, mutation, internalMutation } from './_generated/server';
import { mode } from './schema';
import { teamAccess, requireMember, eligible, audit, requiredText } from './lib/authz';
import type { MutationCtx } from './_generated/server';
import type { Doc, Id } from './_generated/dataModel';
async function allocateCode(ctx: MutationCtx, orgId: Id<'organizations'>) {
  const code = Math.random().toString(36).slice(2, 10).padEnd(8, '0').toUpperCase();
  if (
    await ctx.db
      .query('tasks')
      .withIndex('by_code', (q) => q.eq('orgId', orgId).eq('code', code))
      .first()
  )
    throw new Error('Try again');
  return code;
}
async function dispatch(ctx: MutationCtx, task: Doc<'tasks'>, target?: Id<'memberships'>) {
  if (!task.code) {
    const code = await allocateCode(ctx, task.orgId);
    await ctx.db.patch('tasks', task._id, { code });
    task = { ...task, code };
  }
  const prompt = task.mode === 'mandatory' ? 'START, BLOCK or DONE' : 'ACCEPT or DECLINE';
  const body = [
    task.title + ' · #' + task.code,
    'Priority: ' + task.priority,
    task.dueAt === undefined
      ? ''
      : 'Due: ' + new Date(task.dueAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
    task.details.trim()
      ? task.details.trim().slice(0, 500) + (task.details.trim().length > 500 ? '… (full details in My work)' : '')
      : '',
    'Reply ' + prompt + ' followed by #' + task.code,
  ]
    .filter(Boolean)
    .join('\n');
  if (task.mode === 'open') {
    const roster = await ctx.db
      .query('teamMembers')
      .withIndex('by_team', (q) => q.eq('teamId', task.teamId))
      .take(100);
    let offered = 0;
    for (const link of roster)
      if (await eligible(ctx, task, link.memberId)) {
        offered++;
        await notify(ctx, link.memberId, body, task);
        await ctx.db.insert('offers', {
          orgId: task.orgId,
          taskId: task._id,
          memberId: link.memberId,
          state: 'pending',
        });
      }
    if (offered === 0) throw new Error('No eligible recipients for this open offer');
    await ctx.db.patch('tasks', task._id, { status: 'offered', version: task.version + 1 });
  } else {
    if (!target || !(await eligible(ctx, task, target))) throw new Error('Invalid assignee');
    await notify(ctx, target, body, task);
    if (task.mode === 'mandatory') await schedule(ctx, task);
    if (task.mode === 'confirm')
      await ctx.db.insert('offers', { orgId: task.orgId, taskId: task._id, memberId: target, state: 'pending' });
    await ctx.db.patch('tasks', task._id, {
      assigneeId: target,
      status: task.mode === 'confirm' ? 'offered' : 'assigned',
      version: task.version + 1,
    });
  }
}
export const list = query({
  args: { orgId: v.id('organizations'), teamId: v.id('teams') },
  handler: async (ctx, args) => {
    const { isManager, member } = await teamAccess(ctx, args.orgId, args.teamId);
    const tasks = await ctx.db
      .query('tasks')
      .withIndex('by_team', (q) => q.eq('teamId', args.teamId))
      .order('desc')
      .take(100);

    const offers = await ctx.db
      .query('offers')
      .withIndex('by_member_state', (q) => q.eq('memberId', member._id).eq('state', 'pending'))
      .order('desc')
      .take(100);
    const offered = new Set(offers.filter((o) => o.state === 'pending').map((o) => o.taskId));
    return tasks
      .filter((t) => isManager || t.createdBy === member._id || t.assigneeId === member._id || offered.has(t._id))
      .map((t) => ({ ...t, canRespond: offered.has(t._id) }));
  },
});
export const create = mutation({
  args: {
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    title: v.string(),
    details: v.string(),
    mode,
    assigneeId: v.optional(v.id('memberships')),
    dueAt: v.optional(v.number()),
    priority: v.union(v.literal('low'), v.literal('normal'), v.literal('high')),
    projectId: v.optional(v.id('projects')),
    source: v.optional(v.union(v.literal('manual'), v.literal('draft'))),
    parentId: v.optional(v.id('tasks')),
  },
  handler: async (ctx, args) => {
    const { member, isManager, team } = await teamAccess(ctx, args.orgId, args.teamId);
    if (!isManager && !team.employeeCreate) throw new Error('Task creation denied');
    const target = args.assigneeId;
    if (!isManager && !team.employeeDelegate && (args.mode === 'open' || target !== member._id))
      throw new Error('Delegation denied');
    if (args.mode !== 'open' && (!target || !(await eligible(ctx, args, target))))
      throw new Error('Select an eligible assignee');
    if (args.mode === 'open' && target) throw new Error('Open offers cannot name assignee');
    if (args.projectId) {
      const p = await ctx.db.get('projects', args.projectId);
      if (!p || p.teamId !== args.teamId || p.orgId !== args.orgId) throw new Error('Invalid project');
    }
    if (args.parentId) {
      const p = await ctx.db.get('tasks', args.parentId);
      if (
        !p ||
        p.teamId !== args.teamId ||
        p.orgId !== args.orgId ||
        p.parentId ||
        p.projectId !== args.projectId ||
        (!isManager && p.createdBy !== member._id && p.assigneeId !== member._id)
      )
        throw new Error('Invalid parent task');
    }
    if (
      args.dueAt !== undefined &&
      (!Number.isSafeInteger(args.dueAt) || args.dueAt < 0 || args.dueAt > Date.now() + 5 * 366 * 86400000)
    )
      throw new Error('Invalid deadline');
    const code = await allocateCode(ctx, args.orgId);
    const id = await ctx.db.insert('tasks', {
      code,
      source: args.source,
      orgId: args.orgId,
      teamId: args.teamId,
      title: requiredText(args.title),
      details: args.details.slice(0, 4000),
      mode: args.mode,
      priority: args.priority,
      dueAt: args.dueAt,
      projectId: args.projectId,
      parentId: args.parentId,
      createdBy: member._id,
      status: 'draft',
      version: 1,
    });
    const task = (await ctx.db.get('tasks', id))!;
    if (team.requireAssignmentApproval && (!isManager || args.source === 'draft'))
      await ctx.db.insert('approvals', {
        orgId: args.orgId,
        teamId: args.teamId,
        taskId: id,
        requesterId: member._id,
        targetId: target,
        taskVersion: 1,
        state: 'pending',
        expiresAt: Date.now() + 86400000,
      });
    else await dispatch(ctx, task, target);
    await audit(ctx, member, 'task.created', id);
    return id;
  },
});
export const respond = mutation({
  args: { taskId: v.id('tasks'), accept: v.boolean() },
  handler: async (ctx, { taskId, accept }) => {
    const task = await ctx.db.get('tasks', taskId);
    if (!task) throw new Error('Not found');
    const { member } = await teamAccess(ctx, task.orgId, task.teamId);
    if (!(await respondAs(ctx, task, member, accept))) throw new Error('Offer unavailable');
  },
});
async function respondAs(ctx: MutationCtx, task: Doc<'tasks'>, member: Doc<'memberships'>, accept: boolean) {
  const taskId = task._id;
  const offer = await ctx.db
    .query('offers')
    .withIndex('by_task_member', (q) => q.eq('taskId', taskId).eq('memberId', member._id))
    .unique();
  if (!offer || offer.state !== 'pending' || task.status !== 'offered' || !(await eligible(ctx, task, member._id)))
    return false;
  await ctx.db.patch('offers', offer._id, { state: accept ? 'accepted' : 'declined' });
  if (accept) {
    await schedule(ctx, task);
    await ctx.db.patch('tasks', taskId, { status: 'assigned', assigneeId: member._id, version: task.version + 1 });
    const others = await ctx.db
      .query('offers')
      .withIndex('by_task', (q) => q.eq('taskId', taskId))
      .take(100);
    for (const o of others)
      if (o._id !== offer._id && o.state === 'pending') await ctx.db.patch('offers', o._id, { state: 'closed' });
  } else {
    const remaining = await ctx.db
      .query('offers')
      .withIndex('by_task', (q) => q.eq('taskId', taskId))
      .take(100);
    if (task.mode === 'confirm' || !remaining.some((o) => o.state === 'pending')) {
      await ctx.db.patch('tasks', taskId, { status: 'blocked', assigneeId: undefined, version: task.version + 1 });
    }
  }
  await audit(ctx, member, accept ? 'task.accepted' : 'task.declined', taskId);
  if (task.createdBy !== member._id || !accept)
    await notify(ctx, task.createdBy, (accept ? 'Accepted · ' : 'Declined · ') + task.title, undefined, 'internal');
  return true;
}
export const progress = mutation({
  args: {
    taskId: v.id('tasks'),
    status: v.union(v.literal('in_progress'), v.literal('blocked'), v.literal('completed')),
  },
  handler: async (ctx, args) => {
    const task = await ctx.db.get('tasks', args.taskId);
    if (!task) throw new Error('Not found');
    const { member, isManager } = await teamAccess(ctx, task.orgId, task.teamId);
    if (!isManager && task.assigneeId !== member._id) throw new Error('Access denied');
    if (!(await progressAs(ctx, task, member, args.status))) throw new Error('Invalid transition');
  },
});
async function progressAs(
  ctx: MutationCtx,
  task: Doc<'tasks'>,
  member: Doc<'memberships'>,
  status: 'in_progress' | 'blocked' | 'completed',
) {
  if (task.status === status || !['assigned', 'in_progress', 'blocked'].includes(task.status) || !task.assigneeId)
    return false;
  await ctx.db.patch('tasks', task._id, { status, version: task.version + 1 });
  await audit(ctx, member, 'task.' + status, task._id);
  if (status === 'blocked' || (status === 'completed' && task.createdBy !== member._id))
    await notify(
      ctx,
      task.createdBy,
      (status === 'blocked' ? 'Blocked · ' : 'Completed · ') + task.title,
      undefined,
      'internal',
    );
  return true;
}
export const approvals = query({
  args: { orgId: v.id('organizations'), teamId: v.id('teams') },
  handler: async (ctx, args) => {
    const { isManager } = await teamAccess(ctx, args.orgId, args.teamId);
    if (!isManager) return [];
    return (
      await ctx.db
        .query('approvals')
        .withIndex('by_team_state', (q) => q.eq('teamId', args.teamId).eq('state', 'pending'))
        .order('desc')
        .take(100)
    ).filter((a) => a.orgId === args.orgId);
  },
});
export const resolve = mutation({
  args: { approvalId: v.id('approvals'), approve: v.boolean() },
  handler: async (ctx, args) => {
    const a = await ctx.db.get('approvals', args.approvalId);
    if (!a || a.state !== 'pending' || a.expiresAt < Date.now()) throw new Error('Approval unavailable');
    const { member, isManager } = await teamAccess(ctx, a.orgId, a.teamId);
    if (!isManager) throw new Error('Manager required');
    const task = await ctx.db.get('tasks', a.taskId);
    if (
      !task ||
      task.orgId !== a.orgId ||
      task.teamId !== a.teamId ||
      task.version !== a.taskVersion ||
      task.status !== 'draft'
    )
      throw new Error('Stale approval');
    if (args.approve) {
      const req = await ctx.db.get('memberships', a.requesterId);
      const link = await ctx.db
        .query('teamMembers')
        .withIndex('by_team_member', (q) => q.eq('teamId', a.teamId).eq('memberId', a.requesterId))
        .unique();
      const team = await ctx.db.get('teams', a.teamId);
      if (
        !team ||
        !req?.active ||
        req.orgId !== a.orgId ||
        !link ||
        (req.role !== 'owner' &&
          link.role !== 'manager' &&
          (!team.employeeCreate || (!team.employeeDelegate && (task.mode === 'open' || a.targetId !== req._id))))
      )
        throw new Error('Requester no longer authorized');
      await dispatch(ctx, task, a.targetId);
    } else await ctx.db.patch('tasks', task._id, { status: 'cancelled', version: task.version + 1 });
    await ctx.db.patch('approvals', a._id, { state: args.approve ? 'approved' : 'rejected' });
    await audit(ctx, member, args.approve ? 'approval.approved' : 'approval.rejected', task._id);
  },
});
export const activity = query({
  args: { orgId: v.id('organizations') },
  handler: async (ctx, { orgId }) => {
    const member = await requireMember(ctx, orgId);
    if (member.role !== 'owner') return [];
    return await ctx.db
      .query('auditEvents')
      .withIndex('by_org', (q) => q.eq('orgId', orgId))
      .order('desc')
      .take(50);
  },
});

async function schedule(ctx: MutationCtx, task: Doc<'tasks'>) {
  if (task.dueAt !== undefined && !task.remindedAt)
    await ctx.scheduler.runAt(Math.max(Date.now(), task.dueAt), internal.tasks.remind, { taskId: task._id });
}
export const remind = internalMutation({
  args: { taskId: v.id('tasks') },
  handler: async (ctx, { taskId }) => {
    const t = await ctx.db.get('tasks', taskId);
    if (
      !t?.assigneeId ||
      t.remindedAt ||
      t.dueAt === undefined ||
      t.dueAt > Date.now() ||
      !['assigned', 'in_progress', 'blocked'].includes(t.status)
    )
      return;
    const team = await ctx.db.get('teams', t.teamId);
    if (!team || team.orgId !== t.orgId || team.reminders === false || !(await eligible(ctx, t, t.assigneeId))) return;
    const m = (await ctx.db.get('memberships', t.assigneeId))!;
    const org = await ctx.db.get('organizations', m.orgId);
    if (quiet({ ...m, timezone: m.timezone ?? org?.timezone }, Date.now())) {
      await ctx.scheduler.runAfter(15 * 60000, internal.tasks.remind, { taskId });
      return;
    }
    await ctx.db.patch('tasks', taskId, { remindedAt: Date.now() });
    await notify(ctx, m._id, 'Overdue · ' + t.title + ' · Reply DONE #' + t.code, t, 'reminder');
  },
});
export async function route(ctx: MutationCtx, m: Doc<'memberships'>, body: string, quotedCode?: string | null) {
  const command = /^(ACCEPT|DECLINE|START|BLOCK|DONE)(?:\s+#?([A-Z0-9]{8}))?$/i.exec(body.trim());
  if (!command) return;
  const op = command[1].toUpperCase(),
    code = command[2]?.toUpperCase() ?? quotedCode;
  if (!code || (quotedCode !== undefined && quotedCode !== code))
    return 'Send a new message with the task code, for example DONE #AB123456.';
  const task = await ctx.db
    .query('tasks')
    .withIndex('by_code', (q) => q.eq('orgId', m.orgId).eq('code', code))
    .unique();
  const unavailable = 'Check the task code and current status in My work.';
  if (!task || !(await eligible(ctx, task, m._id))) return unavailable;
  const ok =
    op === 'ACCEPT' || op === 'DECLINE'
      ? await respondAs(ctx, task, m, op === 'ACCEPT')
      : task.assigneeId === m._id &&
        (await progressAs(ctx, task, m, op === 'START' ? 'in_progress' : op === 'BLOCK' ? 'blocked' : 'completed'));
  return ok
    ? 'Updated #' + code + ' · ' + op + (op === 'ACCEPT' ? '. Reply DONE #' + code + ' when finished.' : '')
    : unavailable;
}

async function visibleTask(ctx: import('./_generated/server').QueryCtx, taskId: Id<'tasks'>) {
  const task = await ctx.db.get('tasks', taskId);
  if (!task) throw new Error('Not found');
  const { member, isManager } = await teamAccess(ctx, task.orgId, task.teamId);
  if (!isManager && task.createdBy !== member._id && task.assigneeId !== member._id) {
    const offer = await ctx.db
      .query('offers')
      .withIndex('by_task_member', (q) => q.eq('taskId', taskId).eq('memberId', member._id))
      .unique();
    if (offer?.state !== 'pending') throw new Error('Access denied');
  }
  return member;
}
export const discussion = query({
  args: { taskId: v.id('tasks') },
  handler: async (ctx, { taskId }) => {
    await visibleTask(ctx, taskId);
    const comments = await ctx.db
      .query('comments')
      .withIndex('by_task', (q) => q.eq('taskId', taskId))
      .order('desc')
      .take(40);
    const events = await ctx.db
      .query('auditEvents')
      .withIndex('by_resource', (q) => q.eq('resourceId', taskId))
      .order('desc')
      .take(40);
    return [
      ...comments.map((c) => ({ actor: c.author, body: c.body, at: c._creationTime, id: c._id })),
      ...events.map((e) => ({ actor: e.actorId, body: e.action.split('.').join(' '), at: e.at, id: e._id })),
    ].sort((a, b) => a.at - b.at);
  },
});
export const comment = mutation({
  args: { taskId: v.id('tasks'), body: v.string() },
  handler: async (ctx, { taskId, body }) => {
    const m = await visibleTask(ctx, taskId);
    await ctx.db.insert('comments', { orgId: m.orgId, taskId, body: requiredText(body, 1000), author: m._id });
  },
});
