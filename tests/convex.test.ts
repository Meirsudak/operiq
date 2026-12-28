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

it('drops signed Photon messages from unapproved senders and agents before ingestion', async () => {
  const t = convexTest(schema, modules);
  const secret = 'whsec_' + btoa('synthetic test secret never used externally');
  vi.stubEnv('PHOTON_WEBHOOK_SECRET', secret);
  vi.stubEnv('PHOTON_PROJECT_ID', 'synthetic-project');
  vi.stubEnv('PHOTON_TEST_SENDER', 'test@example.com');
  vi.stubEnv('PHOTON_AGENT_HANDLE', '+15555550123');
  try {
    const msg = {
      id: 'synthetic-message',
      projectId: 'synthetic-project',
      status: 'received',
      platform: 'imessage',
      space: { id: 'synthetic-space', projectId: 'synthetic-project', platform: 'imessage', kind: 'direct' },
      sentBy: { id: 'human', kind: 'human', platform: 'imessage', handle: 'test@example.com' },
      receivedBy: { id: 'agent', kind: 'agent', platform: 'imessage', handle: '+15555550123' },
      content: { type: 'text', format: 'plain', text: 'Hello' },
    };
    async function post(object: typeof msg, eventId: string) {
      const now = new Date();
      const body = JSON.stringify({
        id: eventId,
        type: 'message.received',
        apiVersion: '2026-07-01',
        data: { object },
      });
      return t.fetch('/webhooks/photon', {
        method: 'POST',
        body,
        headers: {
          'webhook-id': eventId,
          'webhook-timestamp': String(Math.floor(now.getTime() / 1000)),
          'webhook-signature': new Webhook(secret).sign(eventId, now, body),
        },
      });
    }
    expect((await post({ ...msg, sentBy: { ...msg.sentBy, handle: 'wrong@example.com' } }, 'bad-1')).status).toBe(204);
    expect((await post({ ...msg, sentBy: { ...msg.sentBy, kind: 'agent' } }, 'bad-2')).status).toBe(204);
    expect((await post({ ...msg, receivedBy: { ...msg.receivedBy, handle: '+15555550124' } }, 'bad-3')).status).toBe(
      204,
    );
    expect(await t.run((ctx) => ctx.db.query('photonEvents').collect())).toHaveLength(0);
    expect((await post(msg, 'good')).status).toBe(204);
    expect(await t.run((ctx) => ctx.db.query('photonEvents').collect())).toHaveLength(1);
  } finally {
    vi.unstubAllEnvs();
  }
});

import { allowed, quiet } from '../convex/lib/notifications';
import { validateAudio, transcribe } from '../convex/providers/voice';
import { afterEach } from 'vitest';
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it('routes precise private replies and denies guesses from another member', async () => {
  const f = await fixture();
  const { orgId, teamId } = f;
  await f.owner.mutation(api.tasks.create, { ...f.args, mode: 'confirm', assigneeId: f.emp });
  const [task] = await f.employee.query(api.tasks.list, { orgId, teamId });
  const status = async () => (await f.owner.query(api.tasks.list, { orgId, teamId }))[0].status;
  await f.employee.mutation(api.messaging.write, { orgId, text: 'accept' });
  await f.second.mutation(api.messaging.write, { orgId, text: 'ACCEPT #' + task.code });
  expect(await status()).toBe('offered');
  await f.employee.mutation(api.messaging.write, { orgId, text: 'accept #' + task.code });
  await f.second.mutation(api.messaging.write, { orgId, text: 'done #' + task.code });
  expect(await status()).toBe('assigned');
  await f.employee.mutation(api.messaging.write, { orgId, text: 'done #' + task.code });
  expect(await status()).toBe('completed');
  expect((await f.owner.query(api.tasks.activity, { orgId })).map((a) => a.action)).toContain('task.completed');
  await expect(f.second.query(api.tasks.discussion, { taskId: task._id })).rejects.toThrow();
});
it('does not let a declined offer become a completed assignment', async () => {
  const f = await fixture();
  const taskId = await f.owner.mutation(api.tasks.create, { ...f.args, mode: 'confirm', assigneeId: f.emp });
  await f.employee.mutation(api.tasks.respond, { taskId, accept: false });
  await expect(f.employee.mutation(api.tasks.progress, { taskId, status: 'completed' })).rejects.toThrow();
});
it('rechecks delegation before approving and does not notify early', async () => {
  const f = await fixture(),
    { orgId, teamId } = f;
  const policy = {
    orgId,
    teamId,
    employeeCreate: true,
    employeeDelegate: true,
    requireAssignmentApproval: true,
    instructions: '',
  };
  await f.owner.mutation(api.workspaces.setPolicy, policy);
  await f.employee.mutation(api.tasks.create, { ...f.args, mode: 'confirm', assigneeId: f.sec });
  expect(await f.second.query(api.messaging.history, { orgId })).toHaveLength(0);
  const [a] = await f.owner.query(api.tasks.approvals, { orgId, teamId });
  await f.owner.mutation(api.workspaces.setPolicy, { ...policy, employeeDelegate: false });
  await expect(f.owner.mutation(api.tasks.resolve, { approvalId: a._id, approve: true })).rejects.toThrow('authorized');
});
it('checks timezone boundaries on both sides of daylight saving', () => {
  for (const date of ['2026-07-01', '2026-12-01']) {
    const utc = date.includes('-07-') ? 12 : 13;
    expect(quiet({ timezone: 'America/New_York' }, Date.parse(date + 'T' + utc + ':00:00Z') - 1)).toBe(true);
    expect(quiet({ timezone: 'America/New_York' }, Date.parse(date + 'T' + utc + ':00:00Z'))).toBe(false);
  }
});
it('schedules only one overdue reminder and skips completed tasks', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-22T15:00:00Z'));
  const f = await fixture(),
    { orgId } = f;
  const input = { ...f.args, mode: 'mandatory' as const, assigneeId: f.emp, dueAt: Date.now() + 1000 };
  const taskId = await f.owner.mutation(api.tasks.create, input);
  const done = await f.owner.mutation(api.tasks.create, input);
  await f.employee.mutation(api.tasks.progress, { taskId: done, status: 'completed' });
  await vi.advanceTimersByTimeAsync(1100);
  await f.owner.finishInProgressScheduledFunctions();
  const count = async () =>
    (await f.employee.query(api.messaging.history, { orgId })).filter((x) => x.body.startsWith('Overdue')).length;
  expect(await count()).toBe(1);
  await f.owner.mutation(internal.tasks.remind, { taskId });
  expect(await count()).toBe(1);
});
it('isolates personal documents and requires review of employee proposals', async () => {
  const f = await fixture();
  const scope = { orgId: f.orgId, teamId: f.teamId };
  const draft = { ...scope, title: 'Checklist', body: 'Sort boxes', scope: 'team' as const };
  const id = await f.employee.mutation(api.knowledge.create, draft);
  await f.owner.mutation(api.knowledge.create, { ...draft, scope: 'individual', memberId: f.emp });
  expect(await f.second.query(api.knowledge.list, scope)).toHaveLength(0);
  await expect(f.employee.mutation(api.knowledge.review, { id, approve: true })).rejects.toThrow();
  await f.owner.mutation(api.knowledge.review, { id, approve: true });
  expect(await f.second.query(api.knowledge.list, scope)).toHaveLength(1);
  expect(await f.employee.query(api.knowledge.list, scope)).toHaveLength(2);
});
it('bounds voice, protects drafts and exercises the full provider path with synthetic responses', async () => {
  const f = await fixture(),
    scope = { orgId: f.orgId, teamId: f.teamId };
  expect(() => validateAudio(new ArrayBuffer(900001))).toThrow();
  expect(() => validateAudio(new ArrayBuffer(16))).toThrow();
  const audio = new TextEncoder().encode('RIFF0000WAVEtest').buffer;
  const mock = vi.fn();
  for (const r of [
    { upload_url: 'https://cdn.assemblyai.com/upload' },
    { id: 'test' },
    { status: 'completed', text: 'Ask Employee to pack' },
    {
      choices: [
        {
          message: {
            content: JSON.stringify({
              title: 'Pack',
              details: 'Boxes',
              mode: 'confirm',
              recipient: 'Employee',
              action: 'execute',
              due: '2026-12-26T13:00',
            }),
          },
        },
      ],
    },
  ])
    mock.mockResolvedValueOnce(Response.json(r));
  vi.stubGlobal('fetch', mock);
  vi.stubEnv('ASSEMBLYAI_API_KEY', 'stub');
  vi.stubEnv('OPERIQ_AI_PROVIDER', 'openai');
  vi.stubEnv('OPERIQ_AI_MODEL', 'stub');
  vi.stubEnv('OPERIQ_AI_API_KEY', 'stub');
  const input = { audio };
  await expect(f.other.action(api.assistant.voice, { ...scope, input })).rejects.toThrow();
  expect(mock).not.toHaveBeenCalled();
  const request = await f.owner.action(api.assistant.voice, { ...scope, input });
  const result = await f.owner.action(api.assistant.draftTask, { ...scope, request });
  expect(result).toEqual({
    title: 'Pack',
    details: 'Boxes',
    mode: 'confirm',
    recipient: 'Employee',
    due: '2026-12-26T13:00',
  });
  expect(await f.owner.query(api.tasks.list, scope)).toEqual([]);
  await expect(f.owner.action(api.assistant.voice, { ...scope, input })).rejects.toThrow('limit');
  mock.mockResolvedValueOnce(new Response('sensitive', { status: 500 }));
  await expect(transcribe('stub', audio)).rejects.toThrow('Transcription unavailable');
});

it('routes signed Photon replies exactly once, isolates voice notes and honors STOP before dispatch', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-22T14:00:00Z'));
  const f = await fixture(),
    { orgId, teamId } = f;
  const secret = 'whsec_' + btoa('synthetic webhook fixture');
  vi.stubEnv('PHOTON_WEBHOOK_SECRET', secret);
  vi.stubEnv('PHOTON_TASKS_ENABLED', 'true');
  vi.stubEnv('PHOTON_PROJECT_ID', 'demo');
  vi.stubEnv('PHOTON_API_KEY', 'stub');
  vi.stubEnv('PHOTON_SECOND_SENDER', 'test-human');
  vi.stubEnv('PHOTON_AGENT_HANDLE', 'test-agent');
  const fetchMock = vi.fn().mockImplementation(async () => Response.json({ id: 'mock' }));
  vi.stubGlobal('fetch', fetchMock);
  const post = async (id: string, text: string, parentMessageId?: string) => {
    const now = new Date(),
      delivery = 'event-' + id;
    const object = {
      id,
      parentMessageId,
      projectId: 'demo',
      status: 'received',
      platform: 'imessage',
      space: { id: 'space', projectId: 'demo', platform: 'imessage', kind: 'direct' },
      sentBy: { id: 'person', kind: 'human', platform: 'imessage', handle: 'test-human' },
      receivedBy: { id: 'device', kind: 'agent', platform: 'imessage', handle: 'test-agent' },
      content:
        text === 'voice'
          ? { type: 'voice', attachmentId: 'pho_att_' + '0'.repeat(26) }
          : { type: 'text', text, format: 'plain' },
    };
    const body = JSON.stringify({ id: delivery, type: 'message.received', apiVersion: '2026-07-01', data: { object } });
    const response = await f.owner.fetch('/webhooks/photon', {
      method: 'POST',
      body,
      headers: {
        'webhook-id': delivery,
        'webhook-timestamp': String(Math.floor(now.getTime() / 1000)),
        'webhook-signature': new Webhook(secret).sign(delivery, now, body),
      },
    });
    expect(response.status).toBe(204);
  };
  const token = 'ab'.repeat(32);
  await f.employee.mutation(api.messaging.preferences, { orgId, timezone: 'UTC', quietStart: 22, quietEnd: 7 });
  await f.employee.mutation(api.messaging.requestLink, { orgId, token });
  await post('link', 'LINK ' + token);
  const [link] = await f.employee.query(api.messaging.links, { orgId });
  expect(link.eligible).toBe(true);
  expect(Object.keys(link).sort()).toEqual(['active', 'eligible', 'id', 'platform']);
  expect(await f.second.query(api.messaging.links, { orgId })).toEqual([]);
  vi.stubEnv('PHOTON_SECOND_SENDER', 'revoked');
  expect((await f.employee.query(api.messaging.links, { orgId }))[0].eligible).toBe(false);
  vi.stubEnv('PHOTON_SECOND_SENDER', 'test-human');
  await post('audio', 'voice');
  const [note] = await f.employee.query(api.messaging.history, { orgId });
  expect(note.voice).toBe(true);
  await expect(
    f.second.mutation(internal.assistant.reserveVoice, { orgId, teamId, message: note._id }),
  ).rejects.toThrow();
  await f.owner.mutation(api.tasks.create, { ...f.args, mode: 'confirm', assigneeId: f.emp });
  await vi.advanceTimersByTimeAsync(1);
  await f.owner.finishInProgressScheduledFunctions();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [task] = await f.employee.query(api.tasks.list, { orgId, teamId });
  await post('unknown', 'ACCEPT', 'unrelated');
  await post('conflict', 'ACCEPT #' + (task.code === 'AAAAAAAA' ? 'BBBBBBBB' : 'AAAAAAAA'), 'mock');
  expect((await f.owner.query(api.tasks.list, { orgId, teamId }))[0].status).toBe('offered');
  await post('accepted', 'ACCEPT', 'mock');
  await post('accepted', 'ACCEPT', 'mock');
  await post('done', 'DONE #' + task.code);
  expect((await f.owner.query(api.tasks.list, { orgId, teamId }))[0].status).toBe('completed');
  expect(
    (await f.employee.query(api.messaging.history, { orgId })).filter((x) => x.body.startsWith('Updated')),
  ).toHaveLength(2);
  await post('optout', 'STOP');
  await vi.advanceTimersByTimeAsync(2);
  await f.owner.finishInProgressScheduledFunctions();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await expect(
    f.employee.mutation(internal.assistant.reserveVoice, { orgId, teamId, message: note._id }),
  ).rejects.toThrow();
});
it('holds manager AI drafts for an exact approval under the team default', async () => {
  const f = await fixture(),
    { orgId, teamId } = f;
  await f.owner.mutation(api.tasks.create, { ...f.args, mode: 'confirm', source: 'draft', assigneeId: f.emp });
  const [a] = await f.owner.query(api.tasks.approvals, { orgId, teamId });
  expect(await f.employee.query(api.messaging.history, { orgId })).toHaveLength(0);
  await f.owner.mutation(api.tasks.resolve, { approvalId: a._id, approve: true });
  expect(await f.employee.query(api.messaging.history, { orgId })).toHaveLength(1);
});

it('independently allowlists the two opted-in Photon sender and agent pairs', () => {
  vi.stubEnv('PHOTON_TEST_SENDER', 'human-one');
  vi.stubEnv('PHOTON_SECOND_SENDER', 'human-two');
  vi.stubEnv('PHOTON_AGENT_HANDLE', 'agent-one');
  vi.stubEnv('PHOTON_SECOND_AGENT_HANDLE', 'agent-two');
  expect(allowed('human-one', 'agent-one')).toBe(true);
  expect(allowed('human-two', 'agent-two')).toBe(true);
  expect(allowed('human-one', 'agent-two')).toBe(false);
  expect(allowed('human-two', 'agent-one')).toBe(false);
  expect(allowed('third-person', 'agent-one')).toBe(false);
  vi.stubEnv('PHOTON_SECOND_AGENT_HANDLE', '');
  expect(allowed('human-two', 'agent-one')).toBe(true);
});

it('closes an open offer when every recipient declines', async () => {
  const f = await fixture();
  const scope = { orgId: f.orgId, teamId: f.teamId };
  const taskId = await f.owner.mutation(api.tasks.create, { ...f.args, mode: 'open' });
  await f.employee.mutation(api.tasks.respond, { taskId, accept: false });
  await f.second.mutation(api.tasks.respond, { taskId, accept: false });
  expect((await f.owner.query(api.tasks.list, scope))[0].status).toBe('offered');
  await f.owner.mutation(api.tasks.respond, { taskId, accept: false });
  expect((await f.owner.query(api.tasks.list, scope))[0].status).toBe('blocked');
  await expect(f.employee.mutation(api.tasks.respond, { taskId, accept: true })).rejects.toThrow('Offer unavailable');
});

it('includes actionable details in the assigned employee inbox and informs only the creator of completion', async () => {
  const f = await fixture();
  const scope = { orgId: f.orgId, teamId: f.teamId };
  const taskId = await f.owner.mutation(api.tasks.create, {
    ...f.args,
    mode: 'confirm',
    assigneeId: f.emp,
    details: 'Pack the labeled boxes.',
    priority: 'high',
    dueAt: Date.now() + 60_000,
  });
  const [task] = await f.employee.query(api.tasks.list, scope);
  const [notification] = await f.employee.query(api.messaging.history, { orgId: f.orgId });
  expect(notification.body).toContain('Pack the labeled boxes.');
  expect(notification.body).toContain('Priority: high');
  expect(notification.body).toContain('UTC');
  expect(notification.body).toContain('ACCEPT or DECLINE followed by #' + task.code);
  expect(await f.second.query(api.messaging.history, { orgId: f.orgId })).toEqual([]);
  await f.employee.mutation(api.tasks.respond, { taskId, accept: true });
  await f.employee.mutation(api.tasks.progress, { taskId, status: 'completed' });
  const creator = await f.owner.query(api.messaging.history, { orgId: f.orgId });
  expect(creator.map((message) => message.body)).toEqual(['Accepted · Pack supplies', 'Completed · Pack supplies']);
  expect(await f.second.query(api.messaging.history, { orgId: f.orgId })).toEqual([]);
});

it('rejects invalid workspace timezones before reminders can fail', async () => {
  const f = await fixture();
  await expect(f.owner.mutation(api.workspaces.create, { name: 'Invalid', timezone: 'Not/AZone' })).rejects.toThrow(
    'Invalid time zone',
  );
});

describe('private calendar connections and staging monitoring', () => {
  function calendar() {
    vi.stubEnv('COMPOSIO_API_KEY', 'synthetic');
    vi.stubEnv('COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID', 'ac_test');
    const mock = vi.fn();
    vi.stubGlobal('fetch', mock);
    return mock;
  }
  it('binds an OAuth flow to one member and returns only free/busy intervals', async () => {
    const f = await fixture(),
      { orgId } = f;
    const mock = calendar();
    const args = { orgId, operation: 'connect' as const };
    await expect(f.other.action(api.integrations.run, args)).rejects.toThrow();
    expect(mock).not.toHaveBeenCalled();
    mock.mockResolvedValueOnce(
      Response.json({ connected_account_id: 'ca_test', redirect_url: 'https://connect.composio.dev/link/test' }),
    );
    expect((await f.employee.action(api.integrations.run, args)).url).toContain('connect.composio.dev');
    const user = orgId + ':' + f.emp;
    expect(JSON.parse(mock.mock.calls[0][1].body).user_id).toBe(user);
    expect((await f.owner.query(api.integrations.status, { orgId })).linked).toBe(false);
    await expect(f.second.action(api.integrations.run, { orgId, operation: 'check' })).rejects.toThrow();
    expect(mock).toHaveBeenCalledTimes(1);
    const account = {
      id: 'ca_test',
      user_id: user,
      status: 'ACTIVE',
      auth_config: { id: 'ac_test', auth_scheme: 'OAUTH2' },
      toolkit: { slug: 'googlecalendar' },
    };
    mock.mockResolvedValueOnce(Response.json({ ...account, user_id: 'another' }));
    expect((await f.employee.action(api.integrations.run, { orgId, operation: 'check' })).busy).toBeUndefined();
    expect(mock).toHaveBeenCalledTimes(2);
    const start = Date.now() + 100000,
      end = start + 60000;
    mock.mockResolvedValueOnce(Response.json(account)).mockResolvedValueOnce(
      Response.json({
        status: 200,
        data: {
          calendars: { primary: { busy: [{ start: new Date(start), end: new Date(end), title: 'private' }] } },
        },
      }),
    );
    const result = await f.employee.action(api.integrations.run, { orgId, operation: 'check' });
    expect(result.busy).toEqual([{ start, end }]);
    expect(JSON.parse(mock.mock.calls[3][1].body)).toMatchObject({
      user_id: user,
      connected_account_id: 'ca_test',
      endpoint: 'https://www.googleapis.com/calendar/v3/freeBusy',
      body: { items: [{ id: 'primary' }] },
    });
    expect((await f.employee.query(api.integrations.status, { orgId })).verifiedAt).toBeTruthy();
    mock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await f.employee.action(api.integrations.run, { orgId, operation: 'disconnect' });
    expect(mock.mock.calls[4][1].method).toBe('DELETE');
    expect((await f.employee.query(api.integrations.status, { orgId })).linked).toBe(false);
  });
  it('rejects untrusted OAuth redirects and never reports them as connected', async () => {
    const f = await fixture(),
      { orgId } = f;
    const mock = calendar();
    mock.mockResolvedValueOnce(
      Response.json({ connected_account_id: 'ca_test', redirect_url: 'https://connect.composio.dev.invalid/private' }),
    );
    const result = await f.employee.action(api.integrations.run, { orgId, operation: 'connect' });
    expect(result.url).toBeUndefined();
    expect((await f.employee.query(api.integrations.status, { orgId })).linked).toBe(false);
  });
  it('only allows a staging owner to send a bounded synthetic Sentry event', async () => {
    const f = await fixture(),
      args = { orgId: f.orgId, operation: 'test' as const };
    vi.stubEnv('SENTRY_DSN', 'https://' + 'a'.repeat(32) + '@o123.ingest.us.sentry.io/123');
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://other.convex.cloud');
    const mock = vi.fn().mockResolvedValue(Response.json({}));
    vi.stubGlobal('fetch', mock);
    await expect(f.owner.action(api.integrations.run, args)).rejects.toThrow();
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://animated-grasshopper-883.convex.cloud');
    await expect(f.employee.action(api.integrations.run, args)).rejects.toThrow();
    await f.owner.action(api.integrations.run, args);
    await expect(f.owner.action(api.integrations.run, args)).rejects.toThrow();
    expect(mock).toHaveBeenCalledTimes(1);
    const event = JSON.parse(mock.mock.calls[0][1].body.split('\n')[2]);
    expect(Object.keys(event).sort()).toEqual(['environment', 'event_id', 'level', 'message', 'platform', 'timestamp']);
    expect(event.message).toContain('synthetic');
  });
});

it('shares the Gemini free minute limit across users and never exposes provider output', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-23T17:00:00Z'));
  const { owner, employee, orgId, teamId } = await fixture();
  vi.stubEnv('OPERIQ_AI_PROVIDER', 'gemini');
  vi.stubEnv('OPERIQ_AI_MODEL', 'gemini-helium');
  vi.stubEnv('OPERIQ_AI_API_KEY', 'fake');
  const mock = vi
    .fn()
    .mockImplementation(async () =>
      Response.json({ choices: [{ finish_reason: 'length', message: { content: 'private output' } }] }),
    );
  vi.stubGlobal('fetch', mock);
  const args = { orgId, teamId, request: 'private request' };
  await expect(owner.action(api.assistant.draftTask, args)).rejects.toThrow('response space');
  for (let i = 0; i < 4; i++) await owner.mutation(internal.assistant.reserveDraft, { orgId, teamId });
  await expect(employee.action(api.assistant.draftTask, args)).rejects.toThrow('usage limit');
  expect(mock).toHaveBeenCalledTimes(1);
  for (let minute = 1; minute <= 3; minute++) {
    vi.advanceTimersByTime(60000);
    for (let i = 0; i < 5; i++) await employee.mutation(internal.assistant.reserveDraft, { orgId, teamId });
  }
  vi.advanceTimersByTime(60000);
  await expect(owner.mutation(internal.assistant.reserveDraft, { orgId, teamId })).rejects.toThrow(
    'Daily AI usage limit',
  );
});

it('voice → AI draft → approval → Photon → accept → overdue reminder → completion (synthetic)', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-22T14:00:00Z'));
  const f = await fixture(),
    { orgId, teamId } = f;
  const secret = 'whsec_' + btoa('synthetic webhook fixture');
  vi.stubEnv('PHOTON_WEBHOOK_SECRET', secret);
  vi.stubEnv('PHOTON_TASKS_ENABLED', 'true');
  vi.stubEnv('PHOTON_PROJECT_ID', 'demo');
  vi.stubEnv('PHOTON_API_KEY', 'stub');
  vi.stubEnv('PHOTON_SECOND_SENDER', 'test-human');
  vi.stubEnv('PHOTON_TEST_SENDER', 'manager');
  vi.stubEnv('PHOTON_AGENT_HANDLE', 'manager-line');
  vi.stubEnv('PHOTON_SECOND_AGENT_HANDLE', 'test-agent');
  vi.stubEnv('PHOTON_AUTO_REPLY_ENABLED', 'false');
  const fetchMock = vi.fn().mockImplementation(async () => Response.json({ id: 'mock' }));
  vi.stubGlobal('fetch', fetchMock);
  const post = async (id: string, text: string, parentMessageId?: string, manager = false) => {
    const now = new Date(),
      delivery = 'event-' + id;
    const object = {
      id,
      parentMessageId,
      projectId: 'demo',
      status: 'received',
      platform: 'imessage',
      space: { id: manager ? 'manager-space' : 'space', projectId: 'demo', platform: 'imessage', kind: 'direct' },
      sentBy: {
        id: manager ? 'owner' : 'person',
        kind: 'human',
        platform: 'imessage',
        handle: manager ? 'manager' : 'test-human',
      },
      receivedBy: {
        id: manager ? 'manager-device' : 'device',
        kind: 'agent',
        platform: 'imessage',
        handle: manager ? 'manager-line' : 'test-agent',
      },
      content:
        text === 'voice'
          ? { type: 'voice', attachmentId: 'pho_att_' + '0'.repeat(26) }
          : { type: 'text', text, format: 'plain' },
    };
    const body = JSON.stringify({ id: delivery, type: 'message.received', apiVersion: '2026-07-01', data: { object } });
    const response = await f.owner.fetch('/webhooks/photon', {
      method: 'POST',
      body,
      headers: {
        'webhook-id': delivery,
        'webhook-timestamp': String(Math.floor(now.getTime() / 1000)),
        'webhook-signature': new Webhook(secret).sign(delivery, now, body),
      },
    });
    expect(response.status).toBe(204);
  };
  const token = 'ab'.repeat(32);
  await f.employee.mutation(api.messaging.preferences, { orgId, timezone: 'UTC', quietStart: 22, quietEnd: 7 });
  await f.employee.mutation(api.messaging.requestLink, { orgId, token });
  await post('link', 'LINK ' + token);
  const managerToken = 'fe'.repeat(32);
  await f.owner.mutation(api.messaging.requestLink, { orgId, token: managerToken });
  await post('manager-link', 'LINK ' + managerToken, undefined, true);
  await post('audio', 'voice', undefined, true);
  await post('audio', 'voice', undefined, true);
  expect(await f.employee.query(api.messaging.history, { orgId })).toHaveLength(0);
  expect(await f.owner.query(api.messaging.history, { orgId })).toHaveLength(1);

  const [note] = await f.owner.query(api.messaging.history, { orgId });
  expect(note.voice).toBe(true);
  await expect(
    f.employee.mutation(internal.assistant.reserveVoice, { orgId, teamId, message: note._id }),
  ).rejects.toThrow();

  vi.stubEnv('ASSEMBLYAI_API_KEY', 'stub');
  vi.stubEnv('OPERIQ_AI_API_KEY', 'stub');
  vi.stubEnv('OPERIQ_AI_MODEL', 'stub');
  vi.stubEnv('OPERIQ_AI_PROVIDER', 'gemini');
  const scope = { orgId, teamId };
  const audio = new TextEncoder().encode('RIFF0000WAVE').buffer;
  fetchMock.mockResolvedValueOnce(new Response(audio));
  for (const data of [
    { upload_url: 'https://cdn.assemblyai.com/upload' },
    { id: 'job' },
    {
      status: 'completed',
      text: 'Ask Employee to pack the labeled boxes for shipment. Ask Employee to confirm the assignment.',
    },
    {
      choices: [
        {
          message: {
            content: JSON.stringify({
              title: 'Pack supplies',
              details: 'Prepare shipment',
              recipient: 'Employee',
              mode: 'confirm',
            }),
          },
        },
      ],
    },
  ])
    fetchMock.mockResolvedValueOnce(Response.json(data));
  const request = await f.owner.action(api.assistant.voice, { ...scope, input: { message: note._id } });
  const draft = await f.owner.action(api.assistant.draftTask, { ...scope, request });
  expect(draft.recipient).toBe('Employee');
  expect(draft.mode).toBe('confirm');
  const taskId = await f.owner.mutation(api.tasks.create, {
    ...f.args,
    title: draft.title,
    details: draft.details,
    assigneeId: f.emp,
    mode: 'confirm',
    dueAt: Date.now() + 3000,
    source: 'draft',
  });
  const [approval] = await f.owner.query(api.tasks.approvals, scope);
  expect(approval.taskId).toBe(taskId);
  expect(await f.employee.query(api.tasks.list, scope)).toHaveLength(0);
  await f.owner.mutation(api.tasks.resolve, { approvalId: approval._id, approve: true });
  await vi.advanceTimersByTimeAsync(2);
  await f.owner.finishInProgressScheduledFunctions();
  expect(fetchMock).toHaveBeenCalledTimes(6);
  expect(fetchMock.mock.calls[0][0]).toContain('/attachments/');
  expect(fetchMock.mock.calls[1][1].body.byteLength).toBe(audio.byteLength);
  expect(JSON.parse(fetchMock.mock.calls[5][1].body)).toMatchObject({ spaceId: 'space', senderId: 'device' });

  await post('accept', 'ACCEPT', 'mock');
  await vi.advanceTimersByTimeAsync(3100);
  await f.owner.finishInProgressScheduledFunctions();
  const [task] = await f.employee.query(api.tasks.list, scope);
  expect(task.status).toBe('assigned');
  expect(
    (await f.employee.query(api.messaging.history, { orgId })).filter((m) => m.body.startsWith('Overdue')),
  ).toHaveLength(1);
  await post('done', 'DONE #' + task.code);
  expect((await f.owner.query(api.tasks.list, scope))[0].status).toBe('completed');
  expect((await f.owner.query(api.tasks.activity, { orgId })).map((x) => x.action)).toContain('task.completed');
  await post('done', 'DONE #' + task.code);
  expect(
    (await f.owner.query(api.tasks.activity, { orgId })).filter((x) => x.action === 'task.completed'),
  ).toHaveLength(1);
  expect((await f.owner.query(api.messaging.history, { orgId })).some((x) => x.body.startsWith('Completed'))).toBe(
    true,
  );
  await post('stop', 'STOP');
  await post('manager-stop', 'STOP', undefined, true);
  for (const person of [f.owner, f.employee])
    expect((await person.query(api.messaging.links, { orgId })).every((link) => !link.active)).toBe(true);
  await vi.advanceTimersByTimeAsync(5);
  await f.owner.finishInProgressScheduledFunctions();
});

describe('personal AI', () => {
  it.each([
    ['openrouter', 'https://openrouter.ai/api/v1/models/user', 'vendor/demo:free', 'vendor/demo:free', 'vendor/image'],
    ['openai', 'https://api.openai.com/v1/models', 'gpt-4o-mini', 'gpt-4o-mini', 'gpt-image-1'],
  ] as const)('loads and filters %s models with the caller key', async (provider, url, id, expected, excluded) => {
    const { owner, other, orgId, teamId } = await fixture();
    const mock = vi.fn().mockResolvedValue(
      Response.json({
        data: [
          { id },
          { id },
          { id: excluded, architecture: { output_modalities: ['image'] } },
          { id: 'invalid model' },
          null,
        ],
      }),
    );
    vi.stubGlobal('fetch', mock);
    const args = { orgId, teamId, provider, apiKey: 'personal-test' };
    await expect(other.action(api.assistant.models, args)).rejects.toThrow('Access denied');
    expect(mock).not.toHaveBeenCalled();
    expect(await owner.action(api.assistant.models, args)).toEqual([expected]);
    expect(mock).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ headers: { Authorization: 'Bearer personal-test' }, redirect: 'error' }),
    );
  });

  it('loads native Gemini names and only offers text generation models', async () => {
    const { owner, other, orgId, teamId } = await fixture();
    const mock = vi
      .fn()
      .mockResolvedValue(
        Response.json({
          models: [
            { name: 'models/gemini-flash', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-other', supportedGenerationMethods: ['countTokens'] },
            { name: 'models/gemini-image', supportedGenerationMethods: ['generateContent'] },
            null,
          ],
        }),
      );
    vi.stubGlobal('fetch', mock);
    const args = { orgId, teamId, provider: 'gemini' as const, apiKey: 'personal-test' };
    await expect(other.action(api.assistant.models, args)).rejects.toThrow('Access denied');
    expect(mock).not.toHaveBeenCalled();
    expect(await owner.action(api.assistant.models, args)).toEqual(['gemini-flash']);
    expect(mock).toHaveBeenCalledWith(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
      expect.objectContaining({ headers: { 'x-goog-api-key': 'personal-test' }, redirect: 'error' }),
    );
  });

  it('keeps personal accounts separate and never sends team instructions or consumes shared quota', async () => {
    const { owner, employee, orgId, teamId } = await fixture();
    const scope = { orgId, teamId };
    await owner.mutation(api.workspaces.setPolicy, {
      ...scope,
      employeeCreate: true,
      employeeDelegate: true,
      requireAssignmentApproval: true,
      instructions: 'internal-only',
    });
    vi.stubEnv('OPERIQ_AI_PROVIDER', 'gemini');
    vi.stubEnv('OPERIQ_AI_MODEL', 'shared');
    vi.stubEnv('OPERIQ_AI_API_KEY', 'shared-key');
    const mock = vi
      .fn()
      .mockImplementation(async () =>
        Response.json({ choices: [{ message: { content: '{"title":"Ship","details":"Box"}' } }] }),
      );
    vi.stubGlobal('fetch', mock);
    const args = { ...scope, request: 'Ship a box' };
    await owner.action(api.assistant.draftTask, {
      ...args,
      personal: { provider: 'openrouter', apiKey: 'owner-test', model: 'vendor/free:free' },
    });
    await employee.action(api.assistant.draftTask, {
      ...args,
      personal: { provider: 'openai', apiKey: 'employee-test', model: 'gpt-demo' },
    });
    await employee.action(api.assistant.draftTask, args);
    expect(
      mock.mock.calls.map(([url, init]) => [
        url,
        init.headers.Authorization,
        JSON.parse(init.body).model,
        init.body.includes('internal-only'),
      ]),
    ).toEqual([
      ['https://openrouter.ai/api/v1/chat/completions', 'Bearer owner-test', 'vendor/free:free', false],
      ['https://api.openai.com/v1/chat/completions', 'Bearer employee-test', 'gpt-demo', false],
      ['https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'Bearer shared-key', 'shared', true],
    ]);
    for (let i = 0; i < 4; i++) await owner.mutation(internal.assistant.reserveDraft, scope);
    await expect(owner.mutation(internal.assistant.reserveDraft, scope)).rejects.toThrow('usage limit');
  });

  it('blocks mismatched keys, scrubs upstream errors and never falls back to the shared account', async () => {
    const { owner, orgId, teamId } = await fixture();
    const mock = vi.fn().mockImplementation(async () => new Response('private payload', { status: 401 }));
    vi.stubGlobal('fetch', mock);
    const args = { orgId, teamId, provider: 'openai' as const, apiKey: 'personal-test' };
    await expect(owner.action(api.assistant.models, { ...args, apiKey: 'sk-or-demo' })).rejects.toThrow(
      'another provider',
    );
    expect(mock).not.toHaveBeenCalled();
    await expect(owner.action(api.assistant.models, args)).rejects.toThrow('model list permissions');
    await expect(
      owner.action(api.assistant.draftTask, {
        orgId,
        teamId,
        request: 'Ship',
        personal: { provider: 'openai', apiKey: args.apiKey, model: 'gpt-demo' },
      }),
    ).rejects.toThrow('API key or model access');
    expect(mock).toHaveBeenCalledTimes(2);
  });
});
