import { v } from 'convex/values';
import { query, mutation } from './_generated/server';
import { mode } from './schema';
import { teamAccess, requireMember, eligible, audit, requiredText } from './lib/authz';
import type { MutationCtx } from './_generated/server';
import type { Doc, Id } from './_generated/dataModel';
async function dispatch(ctx: MutationCtx, task: Doc<'tasks'>, target?: Id<'memberships'>) {
  if (task.mode === 'open') {
    const roster = await ctx.db
      .query('teamMembers')
      .withIndex('by_team', (q) => q.eq('teamId', task.teamId))
      .take(100);
    for (const link of roster)
      if (await eligible(ctx, task, link.memberId))
        await ctx.db.insert('offers', {
          orgId: task.orgId,
          taskId: task._id,
          memberId: link.memberId,
          state: 'pending',
        });
    await ctx.db.patch('tasks', task._id, { status: 'offered', version: task.version + 1 });
  } else {
    if (!target || !(await eligible(ctx, task, target))) throw new Error('Invalid assignee');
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
    if (isManager) return tasks;
    const offers = await ctx.db
      .query('offers')
      .withIndex('by_member', (q) => q.eq('memberId', member._id))
      .take(100);
    const offered = new Set(offers.filter((o) => o.state === 'pending').map((o) => o.taskId));
    return tasks.filter((t) => t.createdBy === member._id || t.assigneeId === member._id || offered.has(t._id));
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
    const id = await ctx.db.insert('tasks', {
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
    if (team.requireAssignmentApproval && !isManager)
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
    const offer = await ctx.db
      .query('offers')
      .withIndex('by_task_member', (q) => q.eq('taskId', taskId).eq('memberId', member._id))
      .unique();
    if (!offer || offer.state !== 'pending' || task.status !== 'offered' || !(await eligible(ctx, task, member._id)))
      throw new Error('Offer unavailable');
    await ctx.db.patch('offers', offer._id, { state: accept ? 'accepted' : 'declined' });
    if (accept) {
      await ctx.db.patch('tasks', taskId, { status: 'assigned', assigneeId: member._id, version: task.version + 1 });
      const others = await ctx.db
        .query('offers')
        .withIndex('by_task', (q) => q.eq('taskId', taskId))
        .take(100);
      for (const o of others)
        if (o._id !== offer._id && o.state === 'pending') await ctx.db.patch('offers', o._id, { state: 'closed' });
    } else if (task.mode === 'confirm') {
      await ctx.db.patch('tasks', taskId, { status: 'blocked', version: task.version + 1 });
    }
    await audit(ctx, member, accept ? 'task.accepted' : 'task.declined', taskId);
  },
});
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
    if (!['assigned', 'in_progress', 'blocked'].includes(task.status) || !task.assigneeId)
      throw new Error('Invalid transition');
    await ctx.db.patch('tasks', task._id, { status: args.status, version: task.version + 1 });
    await audit(ctx, member, 'task.' + args.status, task._id);
  },
});
export const approvals = query({
  args: { orgId: v.id('organizations'), teamId: v.id('teams') },
  handler: async (ctx, args) => {
    const { isManager } = await teamAccess(ctx, args.orgId, args.teamId);
    if (!isManager) return [];
    return (
      await ctx.db
        .query('approvals')
        .withIndex('by_org', (q) => q.eq('orgId', args.orgId))
        .order('desc')
        .take(100)
    ).filter((a) => a.teamId === args.teamId && a.state === 'pending');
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
      if (!req?.active || !link) throw new Error('Requester no longer authorized');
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
