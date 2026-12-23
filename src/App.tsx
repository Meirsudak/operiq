import { useEffect, useState } from 'react';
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
            <TeamView key={team._id} orgId={current} team={team} member={selected.membership} page={page} />
          ) : (
            <div className="panel">No teams available. Ask your workspace owner for an invitation.</div>
          )}
        </main>
      </section>
    </div>
  );
}
function TeamView({
  orgId,
  team,
  member,
  page,
}: {
  orgId: Id<'organizations'>;
  team: Doc<'teams'>;
  member: Doc<'memberships'>;
  page: Page;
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
    [scope, setScope] = useState<'organization' | 'team' | 'manager'>('team'),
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
      ? tasks?.filter((t) => t.assigneeId === member._id || t.createdBy === member._id || t.status === 'offered')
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
                  ? 'Your private incoming messages. AI replies are not configured yet.'
                  : page === 'Approvals'
                    ? 'Review actions before they are carried out.'
                    : page === 'Knowledge'
                      ? 'Find and maintain team procedures.'
                      : page === 'Projects'
                        ? 'Organize tasks into projects.'
                        : 'Configure this team and invite members.'}
          </p>
        </div>
        {(page === 'Overview' || page === 'My work') && (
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
                void run(async () => {
                  await create({
                    ...args,
                    title,
                    details,
                    mode,
                    assigneeId: mode === 'open' ? undefined : (assignee as Id<'memberships'>),
                    projectId: project ? (project as Id<'projects'>) : undefined,
                    parentId: parent ? (parent as Id<'tasks'>) : undefined,
                    dueAt: due ? new Date(due).getTime() : undefined,
                    priority: 'normal',
                  });
                  setTitle('');
                  setDetails('');
                  setForm(false);
                }, 'Task created');
              }}
            >
              <h2>Create task</h2>
              <label>
                Draft with AI (optional)
                <textarea
                  maxLength={2000}
                  value={draftRequest}
                  onChange={(e) => setDraftRequest(e.target.value)}
                  placeholder="Describe what needs doing"
                />
              </label>
              <p className="muted">
                Your request and team instructions are sent to the configured model. Review and edit its draft before
                creating a task.
              </p>
              <button
                type="button"
                disabled={drafting || !draftRequest.trim()}
                onClick={() => {
                  setDrafting(true);
                  void run(async () => {
                    try {
                      const draft = await draftTask({ ...args, request: draftRequest });
                      setTitle(draft.title);
                      setDetails(draft.details);
                    } finally {
                      setDrafting(false);
                    }
                  }, 'Draft ready. Review and choose the assignment before creating.');
                }}
              >
                {drafting ? 'Drafting…' : 'Generate draft'}
              </button>
              <label>
                Title
                <input required value={title} onChange={(e) => setTitle(e.target.value)} />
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
                  Due date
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
              <button className="primary">Create task</button>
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
                      {nameFor(t.assigneeId)}
                      {t.dueAt ? ' · ' + new Date(t.dueAt).toLocaleDateString() : ''}
                    </small>
                    {t.details && <p>{t.details}</p>}
                  </div>
                  <span className={'tag ' + t.status}>{describe(t.status)}</span>
                  {t.status === 'offered' && (t.mode === 'open' || t.assigneeId === member._id) && (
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
                    (t.assigneeId === member._id || manager) && (
                      <div className="actions">
                        <button onClick={() => void run(() => progress({ taskId: t._id, status: 'in_progress' }))}>
                          Start
                        </button>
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
              {p.name}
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
                <span>{tasks?.find((t) => t._id === a.taskId)?.title ?? 'Task assignment'}</span>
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
          {manager && (
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await addKnowledge({ ...args, title: name, body, scope });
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
                  <option value="manager">Team managers</option>
                  {member.role === 'owner' && <option value="organization">Organization</option>}
                </select>
              </label>
              <button className="primary">Save knowledge</button>
            </form>
          )}
          {knowledge?.map((k) => (
            <article className="knowledge" key={k._id}>
              <strong>{k.title}</strong>
              <span className="tag">{k.scope}</span>
              <p>{k.body}</p>
            </article>
          ))}
        </section>
      )}
      {page === 'Inbox' && (
        <>
          <section className="panel">
            <h2>Messaging connections</h2>
            <p>
              Connect an opted-in Photon direct conversation once the workspace operator has configured a line or bot.
              Send the generated LINK code from that conversation.
            </p>
            {links
              ?.filter((l) => l.active)
              .map((l) => (
                <div className="activity" key={l.id}>
                  {l.platform}{' '}
                  <button onClick={() => void run(() => unlink({ orgId, linkId: l.id }), 'Disconnected')}>
                    Unlink
                  </button>
                </div>
              ))}
            <button
              className="primary"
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
            {history?.length ? (
              history.map((m) => (
                <div className="knowledge" key={m._id}>
                  <strong>{m.role === 'user' ? 'You' : 'Operiq'}</strong>
                  <p>{m.body}</p>
                  <small>{new Date(m.createdAt).toLocaleString()}</small>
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
          <section className="panel">
            <h2>Team members</h2>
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
                    await invite({ ...args, token: t, role: 'employee' });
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
                Create employee invite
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
                Require approval for employee assignments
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
