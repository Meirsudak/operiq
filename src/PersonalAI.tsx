import { useState } from 'react';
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
  const [models, setModels] = useState(active?.models ?? []);
  const [model, setModel] = useState(active?.model ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saved = active?.provider === provider ? active.apiKey : '';
  const key = apiKey.trim() || saved;
  function reset(key: string) {
    setKey(key);
    setModels([]);
    setModel('');
    setError('');
  }
  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const options = await load({ ...scope, provider, apiKey: key });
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
      <label>
        {providerNames[provider]} API key
        <input
          disabled={busy}
          type="password"
          autoComplete="off"
          spellCheck={false}
          maxLength={512}
          value={apiKey}
          placeholder={saved ? 'Using current key · paste to replace' : 'Paste your API key'}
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
            }}
          >
            Use this model
          </button>
        </>
      )}
    </section>
  );
}
