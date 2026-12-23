import type { QueryCtx, MutationCtx } from '../_generated/server';
import type { Id, Doc } from '../_generated/dataModel';
type Ctx = QueryCtx | MutationCtx;
export async function currentUser(ctx: Ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error('Sign in required');
  return await ctx.db
    .query('users')
    .withIndex('by_subject', (q) => q.eq('subject', identity.tokenIdentifier))
    .unique();
}
export async function requireMember(ctx: Ctx, orgId: Id<'organizations'>) {
  const user = await currentUser(ctx);
  if (!user) throw new Error('Create a profile first');
  const member = await ctx.db
    .query('memberships')
    .withIndex('by_org_user', (q) => q.eq('orgId', orgId).eq('userId', user._id))
    .unique();
  if (!member?.active) throw new Error('Access denied');
  return member;
}
export async function teamAccess(ctx: Ctx, orgId: Id<'organizations'>, teamId: Id<'teams'>) {
  const member = await requireMember(ctx, orgId);
  const team = await ctx.db.get('teams', teamId);
  if (!team || team.orgId !== orgId) throw new Error('Access denied');
  const tm = await ctx.db
    .query('teamMembers')
    .withIndex('by_team_member', (q) => q.eq('teamId', teamId).eq('memberId', member._id))
    .unique();
  if (member.role !== 'owner' && !tm) throw new Error('Team access denied');
  return { member, team, isManager: member.role === 'owner' || tm?.role === 'manager' };
}
export async function eligible(ctx: Ctx, task: Pick<Doc<'tasks'>, 'orgId' | 'teamId'>, memberId: Id<'memberships'>) {
  const member = await ctx.db.get('memberships', memberId);
  const tm = await ctx.db
    .query('teamMembers')
    .withIndex('by_team_member', (q) => q.eq('teamId', task.teamId).eq('memberId', memberId))
    .unique();
  return !!member?.active && member.orgId === task.orgId && tm?.orgId === task.orgId;
}
export async function audit(ctx: MutationCtx, member: Doc<'memberships'>, action: string, resourceId: string) {
  await ctx.db.insert('auditEvents', { orgId: member.orgId, actorId: member._id, action, resourceId, at: Date.now() });
}
export function requiredText(s: string, max = 160) {
  const value = s.trim();
  if (!value || value.length > max) throw new Error('Invalid text length');
  return value;
}
