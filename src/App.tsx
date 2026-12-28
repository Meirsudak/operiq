import { ChatDraft } from './ChatDraft';
import { PersonalSettings, type PersonalAI } from './PersonalAI';
import { Connections } from './Connections';
import { Voice, Dictation } from './Voice';
import { Discussion } from './Discussion';
import { ConvexError } from 'convex/values';
import { requestDraft, providerNames } from './requestDraft';
import { useEffect, useState, useRef } from 'react';
import { Authenticated, Unauthenticated, AuthLoading, useAction, useMutation, useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-react';
import { api } from '../convex/_generated/api';
import type { Id, Doc } from '../convex/_generated/dataModel';

function Brand() {
  return (
    <div className="brand">
      <span className="mark">
        <i />
        <i />
        <i />
      </span>
      operiq<span className="brand-dot">.</span>
    </div>
  );
}
function describe(s: string) {
  return s.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase());
}
function errorMessage(e: unknown) {
  if (e instanceof ConvexError && typeof e.data === 'string') return e.data;
  return e instanceof Error ? e.message : 'Something went wrong';
}
export function Setup() {
  return (
    <div className="entry">
      <Brand />
      <div className="entrycard">
        <div className="eyebrow">DEVELOPMENT</div>
        <h1>Connect your workspace.</h1>
        <p>
          Operiq is ready for a Convex development deployment and WorkOS AuthKit connection. No live accounts or demo
          data are connected yet.
        </p>
        <code>npm run dev:backend</code>
        <p>
          Set the frontend environment values from the development deployment, then run <code>npm run dev:web</code>.
        </p>
      </div>
    </div>
  );
}
export default function App() {
  const { signIn, signOut } = useAuth();
  return (
    <>
      <AuthLoading>
        <div className="entry">
          <Brand />
          <p>Signing in…</p>
        </div>
      </AuthLoading>
      <Unauthenticated>
        <div className="entry">
          <Brand />
          <div className="entrycard">
            <h1>Your business, in sync.</h1>
            <p>Organize tasks, coordinate teams and stay on top of every moving part.</p>
            {import.meta.env.VITE_APP_ENV === 'Staging' && (
              <p className="muted">Staging preview. Use test data only.</p>
            )}
            <button className="primary" onClick={() => void signIn()}>
              Sign in to Operiq
            </button>
          </div>
        </div>
      </Unauthenticated>
      <Authenticated>
        <Workspace onSignOut={() => void signOut()} />
      </Authenticated>
    </>
  );
}
type Page = 'Overview' | 'My work' | 'Projects' | 'Inbox' | 'Approvals' | 'Knowledge' | 'Settings';
function Workspace({ onSignOut }: { onSignOut: () => void }) {
  const profile = useMutation(api.workspaces.profile),
    createOrg = useMutation(api.workspaces.create),
    join = useMutation(api.workspaces.join);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [name, setName] = useState(''),
    [token, setToken] = useState(sessionStorage.getItem('operiq.pendingInvite') || '');
  const orgs = useQuery(api.workspaces.list, ready ? {} : 'skip');
  const [orgId, setOrgId] = useState<Id<'organizations'>>();
  useEffect(() => {
    void profile()
      .then(() => setReady(true))
      .catch((e) => setError(errorMessage(e)));
  }, [profile]);
  const selected = orgs?.find((x) => x.organization?._id === orgId) ?? orgs?.[0];
  const current = selected?.organization?._id;
  const [page, setPage] = useState<Page>('Overview');
  const teams = useQuery(api.workspaces.teams, current ? { orgId: current } : 'skip');
  const [selectedTeam, setSelectedTeam] = useState<Id<'teams'>>();
  const team = teams?.find((t) => t._id === selectedTeam) ?? teams?.[0];
  const [newTeam, setNewTeam] = useState('');
  const addTeam = useMutation(api.workspaces.addTeam);
  async function run(fn: () => Promise<unknown>) {
    try {
      setError('');
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  if (!ready || orgs === undefined)
    return (
      <div className="entry">
        <Brand />
        <p>{error || 'Loading workspace…'}</p>
      </div>
    );
  if (selected && current && token)
    return (
      <div className="entry">
        <Brand />
        <div className="entrycard">
          <h1>Join another workspace</h1>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button
            className="primary"
            onClick={() =>
              void run(async () => {
                setOrgId(await join({ token }));
                setToken('');
                sessionStorage.removeItem('operiq.pendingInvite');
              })
            }
          >
            Accept invitation
          </button>
          <button
            className="link"
            onClick={() => {
              setToken('');
              sessionStorage.removeItem('operiq.pendingInvite');
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  if (!selected || !current)
    return (
      <div className="entry">
        <Brand />
        <div className="entrycard">
          <h1>Start your workspace</h1>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                setOrgId(await createOrg({ name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }));
                setName('');
              });
            }}
          >
            <label>
              Business name
              <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Acme Studio" />
            </label>
            <button className="primary">Create workspace</button>
          </form>
          <hr />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                setOrgId(await join({ token }));
                setToken('');
                sessionStorage.removeItem('operiq.pendingInvite');
                history.replaceState(null, '', location.pathname);
              });
            }}
          >
            <label>
              Invitation code
              <input value={token} onChange={(e) => setToken(e.target.value)} required />
            </label>
            <button>Join workspace</button>
          </form>
          <button className="link" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </div>
    );
  return (
    <div className="shell">
      <aside>
        <Brand />
        <div className="org-switch">
          <label>
            Workspace
            <select
              value={current}
              onChange={(e) => {
                setOrgId(e.target.value as Id<'organizations'>);
                setSelectedTeam(undefined);
              }}
            >
              {orgs.map(
                (o) =>
                  o.organization && (
                    <option key={o.organization._id} value={o.organization._id}>
                      {o.organization.name}
                    </option>
                  ),
              )}
            </select>
          </label>
        </div>
        <div className="nav-label">WORKSPACE</div>
        {(['Overview', 'My work', 'Projects', 'Inbox', 'Approvals', 'Knowledge', 'Settings'] as Page[]).map((p, i) => (
          <button className={'nav ' + (page === p ? 'active' : '')} key={p} onClick={() => setPage(p)}>
            <span>{['◫', '✓', '▤', '✉', '◇', '▱', '⚙'][i]}</span>
            {p}
          </button>
        ))}
        <div className="nav-label">TEAMS</div>
        {teams?.map((t) => (
          <button
            className={'nav team ' + (team?._id === t._id ? 'selected' : '')}
            key={t._id}
            onClick={() => setSelectedTeam(t._id)}
          >
            <span className="team-dot" />
            {t.name}
          </button>
        ))}
        {selected.membership.role === 'owner' && (
          <form
            className="add-team"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await addTeam({ orgId: current, name: newTeam });
                setNewTeam('');
              });
            }}
          >
            <input
              placeholder="New team"
              aria-label="New team"
              value={newTeam}
              onChange={(e) => setNewTeam(e.target.value)}
              required
            />
            <button aria-label="Add team">+</button>
          </form>
        )}
        <div className="sidebar-bottom">
          <div className="avatar">{selected.organization?.name.slice(0, 1).toUpperCase()}</div>
          <div>
            {describe(selected.membership.role)}
            <small>{import.meta.env.VITE_APP_ENV || 'Development'}</small>
          </div>
          <button className="link" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </aside>
      <section className="content">
        <header>
          <span>
            {selected.organization?.name} / {team?.name ?? 'Workspace'}
          </span>
          <span className="env">● {import.meta.env.VITE_APP_ENV || 'Development'}</span>
        </header>
        <main>
          {token && (
            <div className="panel">
              <h2>Workspace invitation</h2>
              <button
                className="primary"
                onClick={() =>
                  void run(async () => {
                    setOrgId(await join({ token }));
                    setToken('');
                    setSelectedTeam(undefined);
                    history.replaceState(null, '', location.pathname);
                  })
                }
              >
                Accept invitation
              </button>
            </div>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {team ? (
            <TeamView
              navigate={setPage}
              key={selected.membership._id + team._id}
              orgId={current}
              team={team}
              member={selected.membership}
              page={page}
            />
          ) : (
            <div className="panel">No teams available. Ask your workspace owner for an invitation.</div>
          )}
        </main>
      </section>
    </div>
  );
}
function TeamView({
  navigate,
  orgId,
  team,
  member,
  page,
}: {
  orgId: Id<'organizations'>;
  team: Doc<'teams'>;
  member: Doc<'memberships'>;
  page: Page;
  navigate: (p: Page) => void;
}) {
  const args = { orgId, teamId: team._id };
  const tasks = useQuery(api.tasks.list, args),
    roster = useQuery(api.workspaces.teamRoster, args),
    projects = useQuery(api.projects.list, args),
    approvals = useQuery(api.tasks.approvals, args),
    knowledge = useQuery(api.knowledge.list, args),
    activity = useQuery(api.tasks.activity, { orgId }),
    links = useQuery(api.messaging.links, { orgId }),
    history = useQuery(api.messaging.history, { orgId });
  const create = useMutation(api.tasks.create),
    respond = useMutation(api.tasks.respond),
    progress = useMutation(api.tasks.progress),
    resolve = useMutation(api.tasks.resolve),
    addProject = useMutation(api.projects.create),
    addKnowledge = useMutation(api.knowledge.create),
    invite = useMutation(api.workspaces.invite),
    policy = useMutation(api.workspaces.setPolicy),
    requestLink = useMutation(api.messaging.requestLink),
    unlink = useMutation(api.messaging.unlink);
  const services = useQuery(api.assistant.services, { orgId });
  const review = useMutation(api.knowledge.review),
    write = useMutation(api.messaging.write),
    preferences = useMutation(api.messaging.preferences),
    voice = useAction(api.assistant.voice);
  const [drafted, setDrafted] = useState(false),
    [message, setMessage] = useState(''),
    [keyword, setKeyword] = useState(''),
    [reader, setReader] = useState(''),
    [reminders, setReminders] = useState(team.reminders ?? true),
    [inviteRole, setInviteRole] = useState<'employee' | 'manager'>('employee'),
    [priority, setPriority] = useState<'normal' | 'high' | 'low'>('normal');
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const hits = knowledge?.filter(
    (k) => !k.pending && (k.title + ' ' + k.body).toLowerCase().includes(keyword.trim().toLowerCase()),
  );
  const draftRevision = useRef(0);
  function clearGenerated() {
    setTitle('');
    setDetails('');
    setDue('');
    setAssignee('');
    setMode('confirm');
    setDrafted(false);
  }
  function changeRequest(text: string) {
    draftRevision.current++;
    if (drafted) clearGenerated();
    setDraftRequest(text);
    setNotice('');
    setError('');
  }
  function resetTask() {
    draftRevision.current++;
    clearGenerated();
    setProject('');
    setParent('');
    setPriority('normal');
    setDraftRequest('');
  }
  function fromInbox(text: string) {
    resetTask();
    setDraftRequest(text.slice(0, 2000));
    setTitle(text.slice(0, 160));
    setDetails(text.length > 160 ? text : '');
    setForm(true);
    navigate('My work');
  }
  const [personal, setPersonal] = useState<PersonalAI>();
  const draftTask = useAction(api.assistant.draftTask);
  const [draftRequest, setDraftRequest] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [title, setTitle] = useState(''),
    [details, setDetails] = useState(''),
    [mode, setMode] = useState<'mandatory' | 'confirm' | 'open'>('mandatory'),
    [assignee, setAssignee] = useState(''),
    [project, setProject] = useState(''),
    [parent, setParent] = useState(''),
    [due, setDue] = useState(''),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [form, setForm] = useState(false),
    [name, setName] = useState(''),
    [body, setBody] = useState(''),
    [scope, setScope] = useState<'organization' | 'team' | 'manager' | 'individual'>('team'),
    [instructions, setInstructions] = useState(team.instructions),
    [delegation, setDelegation] = useState(team.employeeDelegate),
    [requireApproval, setRequireApproval] = useState(team.requireAssignmentApproval),
    [employeeCreate, setEmployeeCreate] = useState(team.employeeCreate);
  const manager = member.role === 'owner' || roster?.some((r) => r.id === member._id && r.role === 'manager');
  async function run(fn: () => Promise<unknown>, success?: string) {
    try {
      setError('');
      setNotice('');
      await fn();
      if (success) setNotice(success);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const displayed =
    page === 'My work'
      ? tasks?.filter((t) => t.assigneeId === member._id || t.createdBy === member._id || t.canRespond)
      : tasks;
  const nameFor = (id?: Id<'memberships'>) => roster?.find((r) => r.id === id)?.name ?? 'Unassigned';
  return (
    <>
      <div className="page-title">
        <div>
          <div className="eyebrow">{team.name.toUpperCase()}</div>
          <h1>{page}</h1>
          <p>
            {page === 'Overview'
              ? 'Stay on top of your team’s work.'
              : page === 'My work'
                ? 'Your assignments and open offers.'
                : page === 'Inbox'
                  ? 'Turn private notes into tasks or reply to assignments by code.'
                  : page === 'Approvals'
                    ? 'Review actions before they are carried out.'
                    : page === 'Knowledge'
                      ? 'Find and maintain team procedures.'
                      : page === 'Projects'
                        ? 'Organize tasks into projects.'
                        : 'Configure this team and invite members.'}
          </p>
        </div>
        {(manager || team.employeeCreate) && (page === 'Overview' || page === 'My work') && (
          <button className="primary" onClick={() => setForm((v) => !v)}>
            + New task
          </button>
        )}
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {notice && <div className="notice">{notice}</div>}
      {(page === 'Overview' || page === 'My work') && (
        <>
          {page === 'Overview' && (
            <div className="stats">
              {[
                ['Visible tasks', tasks?.length],
                ['In progress', tasks?.filter((t) => t.status === 'in_progress').length],
                ['Completed', tasks?.filter((t) => t.status === 'completed').length],
                ['Pending approvals', approvals?.length],
              ].map(([label, value]) => (
                <div className="stat" key={label}>
                  <small>{label}</small>
                  <strong>{value ?? '—'}</strong>
                </div>
              ))}
            </div>
          )}
          {form && (
            <form
              className="panel form"
              onSubmit={(e) => {
                e.preventDefault();
                if (drafting) return;
                void run(
                  async () => {
                    await create({
                      ...args,
                      title,
                      details,
                      mode,
                      assigneeId: mode === 'open' ? undefined : (assignee as Id<'memberships'>),
                      projectId: project ? (project as Id<'projects'>) : undefined,
                      parentId: parent ? (parent as Id<'tasks'>) : undefined,
                      dueAt: due ? new Date(due).getTime() : undefined,
                      priority,
                      source: drafted ? 'draft' : 'manual',
                    });
                    resetTask();
                    setForm(false);
                  },
                  team.requireAssignmentApproval && (!manager || drafted)
                    ? 'Task submitted for approval'
                    : 'Task created',
                );
              }}
            >
              <h2>Create task</h2>
              <fieldset className="draft-fields" disabled={drafting}>
                <label>
                  Task request (optional)
                  <textarea
                    maxLength={2000}
                    value={draftRequest}
                    onChange={(e) => changeRequest(e.target.value)}
                    placeholder="Describe what needs doing"
                  />
                </label>
                {services && !services.voice && (
                  <Dictation
                    onText={(text) => {
                      changeRequest(text);
                      setTitle(text.slice(0, 160));
                      setDetails(text);
                      setDrafted(false);
                    }}
                  />
                )}
                {services?.voice && (
                  <Voice
                    scope={args}
                    onText={(text) => {
                      changeRequest(text);
                      setTitle(text.slice(0, 160));
                      setDetails(text);
                      setDrafted(false);
                    }}
                  />
                )}
                <ChatDraft
                  request={draftRequest}
                  onDraft={(draft) => {
                    draftRevision.current++;
                    setError('');
                    setNotice('Review the imported task before creating it.');
                    setTitle(draft.title);
                    setDetails(draft.details);
                    if (drafted) {
                      setMode('confirm');
                      setDue('');
                      setAssignee('');
                    }
                    setDrafted(true);
                  }}
                />
                {personal || services?.ai ? (
                  <>
                    <p className="muted">
                      {personal
                        ? `Your request goes to ${providerNames[personal.provider]} · ${personal.model} using your key. Team instructions are excluded.`
                        : 'Your request and team instructions go to the shared model.'}{' '}
                      Review the draft before creating a task.
                    </p>
                    <button
                      type="button"
                      disabled={drafting || !draftRequest.trim()}
                      onClick={() => {
                        const revision = ++draftRevision.current;
                        setDrafting(true);
                        void run(async () => {
                          try {
                            const draft = await requestDraft({
                              clear: clearGenerated,
                              generated: drafted,
                              current: () => draftRevision.current === revision,
                              generate: () =>
                                draftTask({
                                  ...args,
                                  timezone,
                                  request: draftRequest,
                                  personal: personal && {
                                    provider: personal.provider,
                                    model: personal.model,
                                    apiKey: personal.apiKey,
                                  },
                                }),
                            });
                            if (!draft) return;
                            setNotice('Draft ready. Review and choose the assignment before creating.');
                            setDrafted(true);
                            const matches = roster?.filter(
                              (r) => r.name.trim().toLowerCase() === draft.recipient?.toLowerCase(),
                            );
                            setAssignee(matches?.length === 1 && draft.mode !== 'open' ? matches[0].id : '');
                            setMode(draft.mode ?? 'confirm');
                            setDue(draft.due ?? '');
                            setTitle(draft.title);
                            setDetails(draft.details);
                          } finally {
                            setDrafting(false);
                          }
                        });
                      }}
                    >
                      {drafting ? 'Drafting…' : personal ? 'Generate with personal API' : 'Generate with shared AI'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!draftRequest.trim()}
                    onClick={() => {
                      setTitle(draftRequest.slice(0, 160));
                      setDetails(draftRequest);
                      setDrafted(false);
                    }}
                  >
                    Use request as task
                  </button>
                )}
                <label>
                  Title
                  <input required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label>
                  Description
                  <textarea value={details} onChange={(e) => setDetails(e.target.value)} />
                </label>
                <div className="fields">
                  <label>
                    Assignment
                    <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                      <option value="mandatory">Mandatory</option>
                      <option value="confirm">Accept or decline</option>
                      <option value="open">Open offer</option>
                    </select>
                  </label>
                  {mode !== 'open' && (
                    <label>
                      Assignee
                      <select required value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                        <option value="">Choose</option>
                        {roster?.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Priority
                    <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                    </select>
                  </label>
                  <label>
                    Due date ({timezone})
                    <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
                  </label>
                  <label>
                    Project
                    <select
                      value={project}
                      onChange={(e) => {
                        setProject(e.target.value);
                        setParent('');
                      }}
                    >
                      <option value="">None</option>
                      {projects?.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Parent task
                    <select value={parent} onChange={(e) => setParent(e.target.value)}>
                      <option value="">None</option>
                      {tasks
                        ?.filter((t) => !t.parentId && (t.projectId ?? '') === project)
                        .map((t) => (
                          <option key={t._id} value={t._id}>
                            {t.title}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                {team.requireAssignmentApproval && (!manager || drafted) && (
                  <p>Review in Approvals before this assignment goes out.</p>
                )}
              </fieldset>
              <button disabled={drafting} className="primary">
                {drafted ? 'Confirm and create task' : 'Create task'}
              </button>
            </form>
          )}
          <section className="panel">
            <div className="section-title">
              <h2>{page === 'My work' ? 'My tasks' : 'Team tasks'}</h2>
              <small>Live workspace</small>
            </div>
            {displayed === undefined ? (
              <p>Loading tasks…</p>
            ) : displayed.length === 0 ? (
              <div className="empty">
                <span>✓</span>
                <h3>No tasks yet</h3>
                <p>Create a task to get your team moving.</p>
              </div>
            ) : (
              displayed.map((t) => (
                <div className="task" key={t._id}>
                  <div className={'status-dot ' + t.status} />
                  <div className="task-title">
                    <strong>{t.title}</strong>
                    <small>
                      {t.code && '#' + t.code + ' · '}
                      {nameFor(t.assigneeId)} · {t.priority} priority · {t.source ?? 'manual'}
                      {t.parentId && ' · Subtask'}
                      {t.dueAt ? ' · ' + new Date(t.dueAt).toLocaleString() : ''}
                    </small>
                    {t.details && <p>{t.details}</p>}
                    {t.remindedAt && <small>Reminder in inbox · {new Date(t.remindedAt).toLocaleString()}</small>}
                    <Discussion taskId={t._id} name={nameFor} />
                  </div>
                  <span className={'tag ' + t.status}>{describe(t.status)}</span>
                  {t.canRespond && (
                    <div className="actions">
                      <button onClick={() => void run(() => respond({ taskId: t._id, accept: true }), 'Accepted')}>
                        Accept
                      </button>
                      <button onClick={() => void run(() => respond({ taskId: t._id, accept: false }), 'Declined')}>
                        Decline
                      </button>
                    </div>
                  )}
                  {['assigned', 'in_progress', 'blocked'].includes(t.status) &&
                    t.assigneeId &&
                    (t.assigneeId === member._id || manager) && (
                      <div className="actions">
                        {t.status !== 'in_progress' && (
                          <button onClick={() => void run(() => progress({ taskId: t._id, status: 'in_progress' }))}>
                            Start
                          </button>
                        )}
                        {t.status !== 'blocked' && (
                          <button onClick={() => void run(() => progress({ taskId: t._id, status: 'blocked' }))}>
                            Block
                          </button>
                        )}
                        <button onClick={() => void run(() => progress({ taskId: t._id, status: 'completed' }))}>
                          Complete
                        </button>
                      </div>
                    )}
                </div>
              ))
            )}
          </section>
          {page === 'Overview' && member.role === 'owner' && (
            <section className="panel">
              <h2>Recent activity</h2>
              {activity?.length ? (
                activity.slice(0, 6).map((a) => (
                  <div className="activity" key={a._id}>
                    {a.action.replace(/\./g, ' ')}
                    <small>{new Date(a.at).toLocaleString()}</small>
                  </div>
                ))
              ) : (
                <p className="muted">No activity recorded yet.</p>
              )}
            </section>
          )}
        </>
      )}
      {page === 'Projects' && (
        <section className="panel">
          <h2>Projects</h2>
          {manager && (
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await addProject({ ...args, name });
                  setName('');
                }, 'Project created');
              }}
            >
              <input placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} required />
              <button className="primary">Add project</button>
            </form>
          )}
          {projects?.map((p) => (
            <div className="activity" key={p._id}>
              <details>
                <summary>{p.name}</summary>
                {tasks
                  ?.filter((t) => t.projectId === p._id)
                  .map((t) => (
                    <p key={t._id}>
                      {t.title} · {describe(t.status)} · {nameFor(t.assigneeId)}
                    </p>
                  ))}
                {!tasks?.some((t) => t.projectId === p._id) && <p>No visible tasks yet.</p>}
              </details>
            </div>
          ))}
          {projects?.length === 0 && <p className="muted">No projects yet.</p>}
        </section>
      )}
      {page === 'Approvals' && (
        <section className="panel">
          <h2>Pending approvals</h2>
          {approvals?.length ? (
            approvals.map((a) => (
              <div className="activity" key={a._id}>
                <span>
                  {tasks?.find((t) => t._id === a.taskId)?.title ?? 'Task assignment'} · {nameFor(a.requesterId)} →{' '}
                  {a.targetId ? nameFor(a.targetId) : 'Open offer'}
                  <br />
                  <small>Expires {new Date(a.expiresAt).toLocaleString()}</small>
                </span>
                <div className="actions">
                  <button
                    className="primary"
                    onClick={() => void run(() => resolve({ approvalId: a._id, approve: true }))}
                  >
                    Approve
                  </button>
                  <button onClick={() => void run(() => resolve({ approvalId: a._id, approve: false }))}>Reject</button>
                </div>
              </div>
            ))
          ) : (
            <p className="muted">No pending approvals.</p>
          )}
        </section>
      )}
      {page === 'Knowledge' && (
        <section className="panel">
          <h2>Accessible knowledge</h2>
          {
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await addKnowledge({
                    ...args,
                    title: name,
                    body,
                    scope: manager ? scope : 'team',
                    memberId: scope === 'individual' && manager ? (reader as Id<'memberships'>) : undefined,
                  });
                  setName('');
                  setBody('');
                }, 'Saved');
              }}
            >
              <label>
                Document title
                <input required value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                Knowledge
                <textarea required value={body} onChange={(e) => setBody(e.target.value)} />
              </label>
              <label>
                Visibility
                <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
                  <option value="team">Team</option>
                  {manager && (
                    <>
                      <option value="manager">Team managers</option>
                      <option value="individual">Individual</option>
                    </>
                  )}
                  {member.role === 'owner' && <option value="organization">Organization</option>}
                </select>
              </label>
              {manager && scope === 'individual' && (
                <label>
                  Reader
                  <select required value={reader} onChange={(e) => setReader(e.target.value)}>
                    <option value="">Select person</option>
                    {roster?.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button className="primary">{manager ? 'Save knowledge' : 'Propose team procedure'}</button>
            </form>
          }
          <label>
            Search procedures
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Enter a keyword"
            />
          </label>
          {keyword.trim() && hits?.length === 0 && <p>No matching procedure in your accessible sources.</p>}
          {knowledge
            ?.filter((k) => k.pending)
            .map((k) => (
              <article className="knowledge" key={k._id}>
                <strong>Pending · {k.title}</strong>
                <p>{k.body}</p>
                {manager && (
                  <div className="actions">
                    {[true, false].map((approve) => (
                      <button key={String(approve)} onClick={() => void run(() => review({ id: k._id, approve }))}>
                        {approve ? 'Publish' : 'Reject'}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
          {hits?.map((k) => (
            <article className="knowledge" key={k._id}>
              <strong>
                {k.title} · v{k.version ?? 1}
              </strong>
              <span className="tag">{k.scope}</span>
              <p>
                {keyword.trim()
                  ? k.body.slice(
                      Math.max(0, k.body.toLowerCase().indexOf(keyword.trim().toLowerCase()) - 80),
                      Math.max(0, k.body.toLowerCase().indexOf(keyword.trim().toLowerCase())) + 240,
                    )
                  : k.body}
              </p>
            </article>
          ))}
        </section>
      )}
      {page === 'Inbox' && (
        <>
          <section className="panel">
            <h2>Messaging connections</h2>
            {services && links && (
              <div role="status">
                {!services.photon ? (
                  <p>
                    iMessage is waiting for the workspace operator to configure the Photon line. You can use the private
                    Inbox below.
                  </p>
                ) : !links.some((l) => l.eligible) ? (
                  <p>
                    Generate a code and send it from your own iMessage account to your assigned Photon number. Keep the
                    code private.
                  </p>
                ) : !member.timezone ? (
                  <>
                    <p>Your line is linked. Save notification hours to receive assignments and reminders.</p>
                    <button onClick={() => navigate('Settings')}>Open notification settings</button>
                  </>
                ) : !services.tasks ? (
                  <p>Your line is linked. The workspace operator still needs to enable Photon task messages.</p>
                ) : (
                  <p>Your line is linked and task messages are enabled. Reply STOP to unlink.</p>
                )}
              </div>
            )}
            {links
              ?.filter((l) => l.active)
              .map((l) => (
                <div className="activity" key={l.id}>
                  {l.platform === 'imessage' ? 'iMessage' : l.platform}{' '}
                  {l.eligible ? '· linked' : '· check assigned line and relink'}
                  <button onClick={() => void run(() => unlink({ orgId, linkId: l.id }), 'Disconnected')}>
                    Unlink
                  </button>
                </div>
              ))}
            <button
              className="primary"
              disabled={!services?.photon}
              onClick={() =>
                void run(async () => {
                  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
                    b.toString(16).padStart(2, '0'),
                  ).join('');
                  await requestLink({ orgId, token });
                  setNotice('Send this code from your Photon chat (expires in 10 minutes): LINK ' + token);
                  try {
                    await navigator.clipboard.writeText('LINK ' + token);
                  } catch {
                    /* code displayed */
                  }
                })
              }
            >
              Generate link code
            </button>
          </section>
          <section className="panel">
            <h2>Private inbox</h2>
            <p className="muted">
              Only you can see this inbox in the app. Notes stay in this workspace. Creating a task shares its contents
              with authorized team members.
            </p>
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await write({ orgId, text: message });
                  setMessage('');
                });
              }}
            >
              <label>
                Note or task reply
                <textarea
                  required
                  maxLength={2000}
                  placeholder="Pack the order or DONE #AB123456"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <button className="primary">Send</button>
            </form>
            {history?.length ? (
              history
                .slice()
                .reverse()
                .map((m) => (
                  <div className="knowledge" key={m._id}>
                    <strong>{m.role === 'user' ? 'You' : 'Operiq'}</strong>
                    <p>{m.body}</p>
                    <small>
                      {new Date(m.createdAt).toLocaleString()} {m.delivery && ' · ' + m.delivery}
                    </small>
                    {m.role === 'user' &&
                      (manager || team.employeeCreate) &&
                      (m.voice ? (
                        services?.voice ? (
                          <button
                            disabled={drafting}
                            onClick={() =>
                              void run(async () => {
                                setDrafting(true);
                                try {
                                  fromInbox(await voice({ ...args, input: { message: m._id } }));
                                } finally {
                                  setDrafting(false);
                                }
                              })
                            }
                          >
                            Transcribe with AssemblyAI and review
                          </button>
                        ) : (
                          <p>Transcription unavailable. Type a note instead.</p>
                        )
                      ) : (
                        <button onClick={() => fromInbox(m.body)}>Use in task</button>
                      ))}
                  </div>
                ))
            ) : (
              <p className="muted">No messages received yet.</p>
            )}
          </section>
        </>
      )}
      {page === 'Settings' && (
        <>
          <PersonalSettings
            scope={args}
            active={personal}
            onChange={(choice) => {
              draftRevision.current++;
              setPersonal(choice);
              setNotice(choice ? 'Personal model selected for this team session.' : 'Personal key disconnected.');
              setError('');
            }}
          />
          <section className="panel">
            <h2>Integrations</h2>
            {services &&
              [
                ['Shared AI drafts', services.ai],
                ['AssemblyAI', services.voice],
                ['Photon', services.photon],
                ['Second Photon participant', services.photon && services.second],
                ['Photon link confirmations', services.photon && services.acknowledgement],
                ['Photon task replies', services.photon && services.tasks],
              ].map(([label, on]) => (
                <div className="activity" key={String(label)}>
                  {label}
                  <small>{on ? 'Configured' : 'Not connected'}</small>
                </div>
              ))}
            <p className="muted">Configuration does not verify live delivery.</p>
            <Connections orgId={orgId} />
          </section>
          <form
            className="panel form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void run(
                () =>
                  preferences({
                    orgId,
                    timezone,
                    quietStart: Number(data.get('start')),
                    quietEnd: Number(data.get('end')),
                  }),
                'Preferences saved',
              );
            }}
          >
            <h2>Notification hours</h2>
            <p>
              Save to enable assignment and reminder messages on your linked line. Quiet hours use {timezone}. Reply
              STOP to unlink.
            </p>
            <div className="fields">
              <label>
                Quiet from (hour)
                <input name="start" type="number" required min="0" max="23" defaultValue={member.quietStart ?? 22} />
              </label>
              <label>
                Until (hour)
                <input name="end" type="number" required min="0" max="23" defaultValue={member.quietEnd ?? 8} />
              </label>
            </div>
            <button>Save notification hours</button>
          </form>
          <section className="panel">
            <h2>Team members</h2>
            {member.role === 'owner' && (
              <label>
                Invitation role
                <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}>
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                </select>
              </label>
            )}
            {roster?.map((r) => (
              <div className="activity" key={r.id}>
                {r.name}
                <small>{r.role}</small>
              </div>
            ))}
            {manager && (
              <button
                className="primary"
                onClick={() =>
                  void run(async () => {
                    const t = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
                      b.toString(16).padStart(2, '0'),
                    ).join('');
                    await invite({ ...args, token: t, role: inviteRole });
                    const u = new URL(import.meta.env.BASE_URL, location.origin);
                    u.searchParams.set('invite', t);
                    setNotice('Invitation (expires in 24 hours): ' + u.toString());
                    try {
                      await navigator.clipboard.writeText(u.toString());
                    } catch {
                      /* displayed above */
                    }
                  })
                }
              >
                Create {inviteRole} invite
              </button>
            )}
          </section>
          {member.role === 'owner' && (
            <form
              className="panel form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(
                  () =>
                    policy({
                      ...args,
                      instructions,
                      reminders,
                      employeeCreate,
                      employeeDelegate: delegation,
                      requireAssignmentApproval: requireApproval,
                    }),
                  'Settings saved',
                );
              }}
            >
              <h2>Team policy</h2>
              <label className="check">
                <input type="checkbox" checked={reminders} onChange={(e) => setReminders(e.target.checked)} />
                Send one overdue reminder per assigned task
              </label>
              <label className="check">
                <input type="checkbox" checked={employeeCreate} onChange={(e) => setEmployeeCreate(e.target.checked)} />
                Employees can create tasks
              </label>
              <label className="check">
                <input type="checkbox" checked={delegation} onChange={(e) => setDelegation(e.target.checked)} />
                Employees can delegate
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                />
                Require approval for employee assignments and AI drafts
              </label>
              <label>
                Team AI instructions
                <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} />
              </label>
              <button className="primary">Save policy</button>
            </form>
          )}
        </>
      )}
    </>
  );
}
