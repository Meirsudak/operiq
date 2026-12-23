import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { currentUser, requireMember, teamAccess, audit, requiredText } from './lib/authz';
export const profile = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error('Sign in required');
    const user = await currentUser(ctx);
    if (user) return user._id;
    return await ctx.db.insert('users', {
      subject: identity.tokenIdentifier,
      name: identity.name?.slice(0, 100) || 'Team member',
    });
  },
});
export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return [];
    const memberships = await ctx.db
      .query('memberships')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .take(100);
    return await Promise.all(
      memberships
        .filter((m) => m.active)
        .map(async (m) => ({ membership: m, organization: await ctx.db.get('organizations', m.orgId) })),
    );
  },
});
export const create = mutation({
  args: { name: v.string(), timezone: v.string() },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    if (!user) throw new Error('Create a profile first');
    const timezone = requiredText(args.timezone, 80);
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    } catch {
      throw new Error('Invalid time zone');
    }
    const orgId = await ctx.db.insert('organizations', {
      name: requiredText(args.name),
      timezone,
    });
    const memberId = await ctx.db.insert('memberships', { orgId, userId: user._id, role: 'owner', active: true });
    const teamId = await ctx.db.insert('teams', {
      orgId,
      name: 'Operations',
      employeeCreate: true,
      employeeDelegate: false,
      crossTeamDelegate: false,
      requireAssignmentApproval: true,
      instructions: '',
    });
    await ctx.db.insert('teamMembers', { orgId, teamId, memberId, role: 'manager' });
    return orgId;
  },
});
export const teams = query({
  args: { orgId: v.id('organizations') },
  handler: async (ctx, { orgId }) => {
    const m = await requireMember(ctx, orgId);
    if (m.role === 'owner')
      return await ctx.db
        .query('teams')
        .withIndex('by_org', (q) => q.eq('orgId', orgId))
        .take(100);
    const links = await ctx.db
      .query('teamMembers')
      .withIndex('by_member', (q) => q.eq('memberId', m._id))
      .take(100);
    return (await Promise.all(links.filter((l) => l.orgId === orgId).map((l) => ctx.db.get('teams', l.teamId)))).filter(
      (t) => t !== null,
    );
  },
});
export const addTeam = mutation({
  args: { orgId: v.id('organizations'), name: v.string() },
  handler: async (ctx, { orgId, name }) => {
    const m = await requireMember(ctx, orgId);
    if (m.role !== 'owner') throw new Error('Owner required');
    const teamId = await ctx.db.insert('teams', {
      orgId,
      name: requiredText(name),
      employeeCreate: true,
      employeeDelegate: false,
      crossTeamDelegate: false,
      requireAssignmentApproval: true,
      instructions: '',
    });
    await ctx.db.insert('teamMembers', { orgId, teamId, memberId: m._id, role: 'manager' });
    await audit(ctx, m, 'team.created', teamId);
    return teamId;
  },
});
export const teamRoster = query({
  args: { orgId: v.id('organizations'), teamId: v.id('teams') },
  handler: async (ctx, args) => {
    await teamAccess(ctx, args.orgId, args.teamId);
    const links = await ctx.db
      .query('teamMembers')
      .withIndex('by_team', (q) => q.eq('teamId', args.teamId))
      .take(100);
    const rows = await Promise.all(
      links.map(async (l) => {
        const m = await ctx.db.get('memberships', l.memberId);
        if (!m?.active || m.orgId !== args.orgId) return null;
        const u = await ctx.db.get('users', m.userId);
        return { id: m._id, name: u?.name ?? 'Member', role: l.role };
      }),
    );
    return rows.filter((r) => r !== null);
  },
});
export const setPolicy = mutation({
  args: {
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    reminders: v.optional(v.boolean()),
    employeeCreate: v.boolean(),
    employeeDelegate: v.boolean(),
    requireAssignmentApproval: v.boolean(),
    instructions: v.string(),
  },
  handler: async (ctx, args) => {
    const { member, isManager } = await teamAccess(ctx, args.orgId, args.teamId);
    if (!isManager) throw new Error('Manager required');
    // Only owner may change delegation/approval ceilings; team managers may edit instructions.
    if (member.role !== 'owner') throw new Error('Owner required to change policy');
    await ctx.db.patch('teams', args.teamId, {
      reminders: args.reminders,
      employeeCreate: args.employeeCreate,
      employeeDelegate: args.employeeDelegate,
      requireAssignmentApproval: args.requireAssignmentApproval,
      instructions: args.instructions.slice(0, 4000),
    });
    await audit(ctx, member, 'team.policy.changed', args.teamId);
  },
});
async function hashToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid invitation');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
}
export const invite = mutation({
  args: {
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    token: v.string(),
    role: v.union(v.literal('employee'), v.literal('manager')),
  },
  handler: async (ctx, args) => {
    const { member, isManager } = await teamAccess(ctx, args.orgId, args.teamId);
    if (!isManager || (args.role === 'manager' && member.role !== 'owner'))
      throw new Error('Not authorized to invite this role');
    const tokenHash = await hashToken(args.token);
    if (
      await ctx.db
        .query('invites')
        .withIndex('by_hash', (q) => q.eq('tokenHash', tokenHash))
        .unique()
    )
      throw new Error('Invitation already exists');
    await ctx.db.insert('invites', {
      orgId: args.orgId,
      teamId: args.teamId,
      tokenHash,
      role: args.role,
      expiresAt: Date.now() + 86400000,
      used: false,
    });
    await audit(ctx, member, 'invitation.created', args.teamId);
  },
});
export const join = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await currentUser(ctx);
    if (!user) throw new Error('Create a profile first');
    const hash = await hashToken(token);
    const invite = await ctx.db
      .query('invites')
      .withIndex('by_hash', (q) => q.eq('tokenHash', hash))
      .unique();
    if (!invite || invite.used || invite.expiresAt < Date.now()) throw new Error('Invitation unavailable');
    const team = await ctx.db.get('teams', invite.teamId);
    if (!team || team.orgId !== invite.orgId) throw new Error('Invitation invalid');
    const existing = await ctx.db
      .query('memberships')
      .withIndex('by_org_user', (q) => q.eq('orgId', invite.orgId).eq('userId', user._id))
      .unique();
    if (existing && !existing.active) throw new Error('Account inactive');
    const memberId = existing
      ? existing._id
      : await ctx.db.insert('memberships', { orgId: invite.orgId, userId: user._id, role: invite.role, active: true });
    const link = await ctx.db
      .query('teamMembers')
      .withIndex('by_team_member', (q) => q.eq('teamId', invite.teamId).eq('memberId', memberId))
      .unique();
    if (!link)
      await ctx.db.insert('teamMembers', { orgId: invite.orgId, teamId: invite.teamId, memberId, role: invite.role });
    await ctx.db.patch('invites', invite._id, { used: true });
    return invite.orgId;
  },
});
