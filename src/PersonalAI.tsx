import { connectRouter } from './openRouter';
import { useEffect, useRef, useState } from 'react';
import { useAction } from 'convex/react';
import { ConvexError } from 'convex/values';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import type { DraftConfig, DraftProvider } from '../convex/providers/taskDraft';

import { providerNames } from './requestDraft';
export type PersonalAI = DraftConfig & { models: string[] };

export function PersonalSettings({
  scope,
  active,
  onChange,
}: {
  scope: { orgId: Id<'organizations'>; teamId: Id<'teams'> };
  active?: PersonalAI;
  onChange: (config?: PersonalAI) => void;
}) {
  const load = useAction(api.assistant.models);
  const [provider, setProvider] = useState<DraftProvider>(active?.provider ?? 'openrouter');
  const [apiKey, setKey] = useState('');
  const [authorized, setAuthorized] = useState('');
  const [models, setModels] = useState(active?.models ?? []);
  const [model, setModel] = useState(active?.model ?? '');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saved = active?.provider === provider ? active.apiKey : '';
  const key = apiKey.trim() || authorized || saved;
  function reset(key: string) {
    setAuthorized('');
    setKey(key);
    setModels([]);
    setModel('');
    setError('');
  }
  async function signIn() {
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort(), 180000);
    setConnecting(true);
    setBusy(true);
    setError('');
    try {
      const token = await connectRouter(controller.signal);
      controller.signal.throwIfAborted();
      reset('');
      setAuthorized(token);
      setConnecting(false);
      await refresh(token);
    } catch {
      setError('Sign-in cancelled or unavailable. Allow pop-ups and try again, or enter an OpenRouter API key.');
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setConnecting(false);
      setBusy(false);
    }
  }
  async function refresh(credential = key) {
    setBusy(true);
    setError('');
    try {
      const options = await load({ ...scope, provider, apiKey: credential });
      setModels(options);
      if (!options.includes(model)) setModel('');
    } catch (e) {
      setModels([]);
      setModel('');
      setError(
        e instanceof ConvexError && typeof e.data === 'string'
          ? e.data
          : 'Unable to load models. Check your team permissions and try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel form personal-ai">
      <h2>Personal AI</h2>
      <p>
        Already have ChatGPT, Claude, Claude Code or Gemini? Choose <strong>Use my chat subscription</strong> in New
        task to copy a prompt and import a reply from your signed-in app.
      </p>
      <h3>API access · billed separately</h3>
      <div className="activity" role="status">
        <strong>{active ? providerNames[active.provider] + ' · ' + active.model : 'No personal key in use'}</strong>
        {active && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              reset('');
              onChange();
            }}
          >
            Disconnect
          </button>
        )}
      </div>
      <p className="muted">
        Use your own account for task drafts. Operiq sends your key through its server to the selected provider. It
        stays in memory for this team until you disconnect, change teams, refresh or sign out. Your provider may charge
        for drafts.
      </p>
      <label>
        Provider
        <select
          disabled={busy}
          value={provider}
          onChange={(e) => {
            reset('');
            setProvider(e.target.value as DraftProvider);
          }}
        >
          {Object.entries(providerNames).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {provider === 'openrouter' && (
        <>
          <p className="muted">
            OpenRouter sign-in authorizes an API key for this session. Drafts use OpenRouter credits. Set a limit when
            authorizing. Disconnect clears the local key. You can also{' '}
            <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer">
              revoke it at OpenRouter
            </a>
            .
          </p>
          {connecting ? (
            <button type="button" onClick={() => pending.current?.abort()}>
              Cancel sign-in
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void signIn()}>
              Sign in with OpenRouter
            </button>
          )}
        </>
      )}
      <label>
        {providerNames[provider]} API key
        <input
          disabled={busy}
          type="password"
          autoComplete="off"
          spellCheck={false}
          maxLength={512}
          value={apiKey}
          placeholder={
            authorized
              ? 'Authorized · choose a model below'
              : saved
                ? 'Using current key · paste to replace'
                : 'Paste your API key'
          }
          onChange={(e) => reset(e.target.value)}
        />
      </label>
      <button type="button" disabled={busy || !key} onClick={() => void refresh()}>
        {busy ? 'Loading models…' : models.length ? 'Refresh models' : 'Load models'}
      </button>
      {error && <p role="alert">{error}</p>}
      {!!models.length && (
        <>
          <label>
            Task model
            <select disabled={busy} value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">Choose from {models.length} models</option>
              {models.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">
            Choose a chat model that can return JSON. Listing a model does not guarantee access to generate drafts.
          </p>
          <button
            type="button"
            className="primary"
            disabled={busy || !model}
            onClick={() => {
              onChange({ provider, apiKey: key, model, models });
              setKey('');
              setAuthorized('');
            }}
          >
            Use this model
          </button>
        </>
      )}
    </section>
  );
}
