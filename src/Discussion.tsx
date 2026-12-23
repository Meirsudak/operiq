import { useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
export function Discussion({ taskId, name }: { taskId: Id<'tasks'>; name: (id: Id<'memberships'>) => string }) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(''),
    [error, setError] = useState(false);
  const rows = useQuery(api.tasks.discussion, open ? { taskId } : 'skip');
  const add = useMutation(api.tasks.comment);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>History and comments</summary>
      {rows?.map((r) => (
        <p key={r.id}>
          <b>{name(r.actor)}</b> · {new Date(r.at).toLocaleString()}
          <br />
          {r.body}
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(false);
          void add({ taskId, body: text })
            .then(() => setText(''))
            .catch(() => setError(true));
        }}
      >
        <input
          required
          maxLength={1000}
          aria-label="Comment"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a comment"
        />
        <button>Post</button>
        {error && <p role="alert">Could not post comment.</p>}
      </form>
    </details>
  );
}
