import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
const modules = import.meta.glob('../convex/**/*.ts');
async function fixture() {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ name: 'Owner', subject: 'owner' });
  const employee = t.withIdentity({ name: 'Employee', subject: 'employee' });
  const other = t.withIdentity({ name: 'Other', subject: 'other' });
  const second = t.withIdentity({ name: 'Second', subject: 'second' });
  for (const u of [owner, employee, other, second]) await u.mutation(api.workspaces.profile, {});
  const orgId = await owner.mutation(api.workspaces.create, { name: 'Demo', timezone: 'America/New_York' });
  const [team] = await owner.query(api.workspaces.teams, { orgId });
  const teamId = team._id;
  const token = 'ab'.repeat(32),
    token2 = 'cd'.repeat(32);
  await owner.mutation(api.workspaces.invite, { orgId, teamId, token, role: 'employee' });
  await owner.mutation(api.workspaces.invite, { orgId, teamId, token: token2, role: 'employee' });
  await employee.mutation(api.workspaces.join, { token });
  await second.mutation(api.workspaces.join, { token: token2 });
  const roster = await owner.query(api.workspaces.teamRoster, { orgId, teamId });
  const emp = roster.find((r) => r.name === 'Employee')!.id;
  const sec = roster.find((r) => r.name === 'Second')!.id;
  const args = { orgId, teamId, title: 'Pack supplies', details: '', priority: 'normal' as const };
  return { owner, employee, other, second, orgId, teamId, emp, sec, args, token };
}
describe('Operiq tenant boundaries and tasks', () => {
  it('rejects cross-organization access and reused invitations', async () => {
    const f = await fixture();
    await expect(f.other.query(api.tasks.list, { orgId: f.orgId, teamId: f.teamId })).rejects.toThrow('Access denied');
    await expect(f.other.mutation(api.workspaces.join, { token: f.token })).rejects.toThrow('Invitation unavailable');
    const another = await f.other.mutation(api.workspaces.create, { name: 'Different company', timezone: 'UTC' });
    await expect(f.other.query(api.tasks.list, { orgId: another, teamId: f.teamId })).rejects.toThrow('Access denied');
  });
  it('enforces employee delegation policy and accepts assigned tasks', async () => {
    const f = await fixture();
    await expect(
      f.employee.mutation(api.tasks.create, { ...f.args, mode: 'mandatory', assigneeId: f.sec }),
    ).rejects.toThrow('Delegation denied');
    const taskId = await f.owner.mutation(api.tasks.create, { ...f.args, mode: 'confirm', assigneeId: f.emp });
    await expect(f.second.mutation(api.tasks.respond, { taskId, accept: true })).rejects.toThrow('Offer unavailable');
    await f.employee.mutation(api.tasks.respond, { taskId, accept: true });
    await f.employee.mutation(api.tasks.progress, { taskId, status: 'completed' });
    expect((await f.owner.query(api.tasks.list, { orgId: f.orgId, teamId: f.teamId }))[0].status).toBe('completed');
  });
  it('claims open offer once', async () => {
    const f = await fixture();
    const taskId = await f.owner.mutation(api.tasks.create, { ...f.args, mode: 'open' });
    const results = await Promise.allSettled([
      f.employee.mutation(api.tasks.respond, { taskId, accept: true }),
      f.second.mutation(api.tasks.respond, { taskId, accept: true }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await f.owner.query(api.tasks.list, { orgId: f.orgId, teamId: f.teamId }))[0].status).toBe('assigned');
  });
  it('validates and consumes approvals once', async () => {
    const f = await fixture();
    const taskId = await f.employee.mutation(api.tasks.create, { ...f.args, mode: 'mandatory', assigneeId: f.emp });
    const [a] = await f.owner.query(api.tasks.approvals, { orgId: f.orgId, teamId: f.teamId });
    expect(a.taskId).toBe(taskId);
    await expect(f.employee.mutation(api.tasks.resolve, { approvalId: a._id, approve: true })).rejects.toThrow(
      'Manager required',
    );
    await f.owner.mutation(api.tasks.resolve, { approvalId: a._id, approve: true });
    await expect(f.owner.mutation(api.tasks.resolve, { approvalId: a._id, approve: true })).rejects.toThrow(
      'Approval unavailable',
    );
  });
  it('authorizes AI drafting and caps requests before external calls', async () => {
    const f = await fixture();
    const scope = { orgId: f.orgId, teamId: f.teamId };
    await expect(f.other.mutation(internal.assistant.reserveDraft, scope)).rejects.toThrow('Access denied');
    const result = await f.owner.mutation(internal.assistant.reserveDraft, scope);
    expect(result).toEqual({ instructions: '' });
    for (let i = 0; i < 4; i++) await f.owner.mutation(internal.assistant.reserveDraft, scope);
    await expect(f.owner.mutation(internal.assistant.reserveDraft, scope)).rejects.toThrow('AI usage limit reached');
    expect(await f.owner.query(api.tasks.list, scope)).toEqual([]);
  });
  it('does not return manager-only knowledge to employees', async () => {
    const f = await fixture();
    await f.owner.mutation(api.knowledge.create, {
      orgId: f.orgId,
      teamId: f.teamId,
      scope: 'manager',
      title: 'Internal',
      body: 'Restricted example',
    });
    await f.owner.mutation(api.knowledge.create, {
      orgId: f.orgId,
      teamId: f.teamId,
      scope: 'team',
      title: 'Manual',
      body: 'General example',
    });
    const result = await f.employee.query(api.knowledge.list, { orgId: f.orgId, teamId: f.teamId });
    expect(result.map((r) => r.title)).toEqual(['Manual']);
  });
});

it('links only via a one-use invitation and deduplicates inbound messages', async () => {
  const f = await fixture();
  const token = 'ef'.repeat(32);
  await f.employee.mutation(api.messaging.requestLink, { orgId: f.orgId, token });
  // Directly call internal ingestion through the same Convex test backend via authorized fixture identity.
  const base = {
    projectId: 'photon-test',
    spaceId: 'test-space',
    peerId: 'test-peer',
    agentId: 'test-agent',
    platform: 'telegram',
  };
  expect(
    await f.owner.mutation(internal.messaging.receive, {
      ...base,
      eventId: 'link-event',
      messageId: 'link-msg',
      text: 'LINK ' + token,
    }),
  ).toBe('linked');
  expect(
    await f.owner.mutation(internal.messaging.receive, {
      ...base,
      eventId: 'event-2',
      messageId: 'msg-2',
      text: 'Hello',
    }),
  ).toBe('received');
  expect(
    await f.owner.mutation(internal.messaging.receive, {
      ...base,
      eventId: 'event-2',
      messageId: 'msg-2',
      text: 'Hello',
    }),
  ).toBe('duplicate');
  expect(
    await f.owner.mutation(internal.messaging.receive, {
      ...base,
      eventId: 'event-3',
      messageId: 'msg-3',
      peerId: 'other',
      text: 'intruder',
    }),
  ).toBe('mismatch');
  expect((await f.employee.query(api.messaging.history, { orgId: f.orgId })).map((m) => m.body)).toEqual(['Hello']);
  expect(await f.second.query(api.messaging.history, { orgId: f.orgId })).toHaveLength(0);
});

import { vi } from 'vitest';
import { Webhook } from 'standardwebhooks';
it('rejects invalid Photon webhook signatures and acknowledges signed unhandled events', async () => {
  const t = convexTest(schema, modules);
  const testSecret = 'whsec_' + btoa('synthetic test secret never used externally');
  vi.stubEnv('PHOTON_WEBHOOK_SECRET', testSecret);
  vi.stubEnv('PHOTON_PROJECT_ID', 'synthetic-project');
  try {
    const body = JSON.stringify({ id: 'test-event', type: 'unhandled' });
    const now = new Date();
    const headers = {
      'webhook-id': 'test-delivery',
      'webhook-timestamp': String(Math.floor(now.getTime() / 1000)),
      'webhook-signature': new Webhook(testSecret).sign('test-delivery', now, body),
    };
    expect(
      (
        await t.fetch('/webhooks/photon', {
          method: 'POST',
          body,
          headers: { ...headers, 'webhook-signature': 'invalid' },
        })
      ).status,
    ).toBe(401);
    expect((await t.fetch('/webhooks/photon', { method: 'POST', body, headers })).status).toBe(204);
  } finally {
    vi.unstubAllEnvs();
  }
});
