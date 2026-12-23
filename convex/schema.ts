import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
export const role = v.union(v.literal('owner'), v.literal('manager'), v.literal('employee'));
export const mode = v.union(v.literal('mandatory'), v.literal('confirm'), v.literal('open'));
export const status = v.union(
  v.literal('draft'),
  v.literal('offered'),
  v.literal('assigned'),
  v.literal('in_progress'),
  v.literal('blocked'),
  v.literal('completed'),
  v.literal('cancelled'),
);
export default defineSchema({
  calendarLinks: defineTable({
    orgId: v.id('organizations'),
    memberId: v.id('memberships'),
    account: v.string(),
    verifiedAt: v.optional(v.number()),
  }).index('by_member', ['memberId']),
  aiRateLimits: defineTable({ key: v.string(), bucket: v.number(), count: v.number() }).index('by_key', ['key']),
  users: defineTable({ subject: v.string(), name: v.string() }).index('by_subject', ['subject']),
  organizations: defineTable({ name: v.string(), timezone: v.string() }),
  memberships: defineTable({
    orgId: v.id('organizations'),
    userId: v.id('users'),
    role,
    timezone: v.optional(v.string()),
    quietStart: v.optional(v.number()),
    quietEnd: v.optional(v.number()),
    active: v.boolean(),
  })
    .index('by_org_user', ['orgId', 'userId'])
    .index('by_user', ['userId'])
    .index('by_org', ['orgId']),
  teams: defineTable({
    orgId: v.id('organizations'),
    name: v.string(),
    reminders: v.optional(v.boolean()),
    employeeCreate: v.boolean(),
    employeeDelegate: v.boolean(),
    crossTeamDelegate: v.boolean(),
    requireAssignmentApproval: v.boolean(),
    instructions: v.string(),
  }).index('by_org', ['orgId']),
  teamMembers: defineTable({
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    memberId: v.id('memberships'),
    role: v.union(v.literal('manager'), v.literal('employee')),
  })
    .index('by_team_member', ['teamId', 'memberId'])
    .index('by_member', ['memberId'])
    .index('by_team', ['teamId']),
  invites: defineTable({
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    tokenHash: v.string(),
    role: v.union(v.literal('manager'), v.literal('employee')),
    expiresAt: v.number(),
    used: v.boolean(),
  }).index('by_hash', ['tokenHash']),
  projects: defineTable({
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    name: v.string(),
    createdBy: v.id('memberships'),
  }).index('by_team', ['teamId']),
  tasks: defineTable({
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    projectId: v.optional(v.id('projects')),
    parentId: v.optional(v.id('tasks')),
    title: v.string(),
    details: v.string(),
    createdBy: v.id('memberships'),
    assigneeId: v.optional(v.id('memberships')),
    mode,
    status,
    priority: v.union(v.literal('low'), v.literal('normal'), v.literal('high')),
    code: v.optional(v.string()),
    remindedAt: v.optional(v.number()),
    source: v.optional(v.string()),
    dueAt: v.optional(v.number()),
    version: v.number(),
  })
    .index('by_team', ['teamId'])
    .index('by_code', ['orgId', 'code'])
    .index('by_assignee', ['assigneeId'])
    .index('by_project', ['projectId']),
  offers: defineTable({
    orgId: v.id('organizations'),
    taskId: v.id('tasks'),
    memberId: v.id('memberships'),
    state: v.union(v.literal('pending'), v.literal('accepted'), v.literal('declined'), v.literal('closed')),
  })
    .index('by_member_state', ['memberId', 'state'])
    .index('by_task_member', ['taskId', 'memberId'])
    .index('by_task', ['taskId'])
    .index('by_member', ['memberId']),
  approvals: defineTable({
    orgId: v.id('organizations'),
    teamId: v.id('teams'),
    taskId: v.id('tasks'),
    requesterId: v.id('memberships'),
    targetId: v.optional(v.id('memberships')),
    taskVersion: v.number(),
    state: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    expiresAt: v.number(),
  })
    .index('by_team_state', ['teamId', 'state'])
    .index('by_org', ['orgId']),
  comments: defineTable({
    taskId: v.id('tasks'),
    orgId: v.id('organizations'),
    author: v.id('memberships'),
    body: v.string(),
  }).index('by_task', ['taskId']),
  auditEvents: defineTable({
    orgId: v.id('organizations'),
    actorId: v.id('memberships'),
    action: v.string(),
    resourceId: v.string(),
    at: v.number(),
  })
    .index('by_resource', ['resourceId'])
    .index('by_org', ['orgId']),
  knowledge: defineTable({
    orgId: v.id('organizations'),
    teamId: v.optional(v.id('teams')),
    scope: v.union(v.literal('organization'), v.literal('team'), v.literal('manager'), v.literal('individual')),
    memberId: v.optional(v.id('memberships')),
    title: v.string(),
    body: v.string(),
    pending: v.optional(v.boolean()),
    version: v.optional(v.number()),
    authorId: v.id('memberships'),
  }).index('by_org', ['orgId']),
  channelLinks: defineTable({
    orgId: v.id('organizations'),
    memberId: v.id('memberships'),
    projectId: v.string(),
    spaceId: v.string(),
    peerId: v.string(),
    agentId: v.string(),
    generation: v.optional(v.string()),
    sender: v.optional(v.string()),
    recipient: v.optional(v.string()),
    platform: v.string(),
    active: v.boolean(),
  })
    .index('by_space', ['projectId', 'spaceId'])
    .index('by_member', ['memberId']),
  linkChallenges: defineTable({
    orgId: v.id('organizations'),
    memberId: v.id('memberships'),
    tokenHash: v.string(),
    expiresAt: v.number(),
    consumed: v.boolean(),
  }).index('by_hash', ['tokenHash']),
  photonEvents: defineTable({ eventId: v.string(), messageId: v.string(), receivedAt: v.number() })
    .index('by_event', ['eventId'])
    .index('by_message', ['messageId']),
  outbound: defineTable({
    generation: v.optional(v.string()),
    memberId: v.optional(v.id('memberships')),
    taskId: v.optional(v.id('tasks')),
    purpose: v.optional(v.string()),
    message: v.optional(v.id('messages')),
    linkId: v.id('channelLinks'),
    body: v.string(),
    state: v.union(v.literal('queued'), v.literal('sending'), v.literal('sent'), v.literal('failed')),
    createdAt: v.number(),
    providerId: v.optional(v.string()),
    parentMessageId: v.optional(v.string()),
  })
    .index('by_link', ['linkId'])
    .index('by_provider', ['linkId', 'providerId']),
  messages: defineTable({
    orgId: v.id('organizations'),
    memberId: v.id('memberships'),
    role: v.union(v.literal('user'), v.literal('assistant')),
    body: v.string(),
    createdAt: v.number(),
    delivery: v.optional(v.string()),
    attachment: v.optional(v.string()),
    link: v.optional(v.id('channelLinks')),
    generation: v.optional(v.string()),
    source: v.optional(v.union(v.literal('web'), v.literal('photon'))),
  }).index('by_member', ['memberId']),
});
