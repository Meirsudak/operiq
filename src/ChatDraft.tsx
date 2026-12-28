import { useState } from 'react';
import { chatPrompt, chats, readChatDraft } from './chatPrompt';

export function ChatDraft({
  request,
  onDraft,
}: {
  request: string;
  onDraft: (draft: ReturnType<typeof readChatDraft>) => void;
}) {
  const [chat, setChat] = useState<keyof typeof chats>('ChatGPT');
  const [reply, setReply] = useState('');
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);
  const [previous, setPrevious] = useState(request);
  if (previous !== request) {
    setPrevious(request);
    setReply('');
    setMessage('');
    setManual(false);
  }
  const prompt = chatPrompt(request);
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setManual(false);
      setMessage('Copied. Paste the prompt in your chat and send it.');
    } catch {
      setManual(true);
      setMessage('Select and copy the prompt below.');
    }
  }
  return (
    <details className="chat-draft">
      <summary>Use my chat subscription</summary>
      <div className="form">
        <p className="muted">
          Use your own chat account without an API key. Only paste task information you’re allowed to share. Operiq
          never signs in for you or sends this prompt automatically.
        </p>
        <label>
          Chat app
          <select
            value={chat}
            onChange={(e) => {
              setChat(e.target.value as keyof typeof chats);
              setReply('');
              setMessage('');
              setManual(false);
            }}
          >
            {Object.keys(chats).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button type="button" disabled={!request.trim()} onClick={() => void copy()}>
            Copy task prompt
          </button>
          {chats[chat] && (
            <a href={chats[chat]} target="_blank" rel="noopener noreferrer">
              Open {chat} ↗
            </a>
          )}
        </div>
        <p className="muted">
          {!request.trim()
            ? 'Enter a task request above first.'
            : chats[chat]
              ? 'Sign in and choose a model in your chat. Paste the prompt there and copy the JSON reply back here.'
              : 'Use your signed-in Claude Code session in a trusted workspace. Review the prompt before pasting. No tool permissions are needed.'}
        </p>
        {manual && <textarea aria-label="Task prompt" readOnly value={prompt} onFocus={(e) => e.target.select()} />}
        <label>
          Paste the chat reply
          <textarea
            value={reply}
            maxLength={10000}
            placeholder='{"title":"Pack order","details":"Check the packing slip."}'
            onChange={(e) => {
              setReply(e.target.value);
              setMessage('');
            }}
          />
        </label>
        <button
          type="button"
          disabled={!reply.trim()}
          onClick={() => {
            try {
              onDraft(readChatDraft(reply));
              setReply('');
              setMessage('Draft imported. Review the fields below before creating the task.');
            } catch {
              setMessage('Paste the complete JSON reply with a title and details as text.');
            }
          }}
        >
          Import title and details
        </button>
        <small role="status">{message}</small>
      </div>
    </details>
  );
}
