import { useState, useEffect, useRef } from 'react';
import { useAction } from 'convex/react';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
export function Voice({
  scope,
  onText,
}: {
  scope: { orgId: Id<'organizations'>; teamId: Id<'teams'> };
  onText: (text: string) => void;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const [clip, setClip] = useState<Blob>();
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState('');
  const player = useRef<HTMLAudioElement>(null);
  const voice = useAction(api.assistant.voice);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => {
    if (clip) {
      const u = URL.createObjectURL(clip);
      if (player.current) player.current.src = u;
      return () => URL.revokeObjectURL(u);
    }
  }, [clip]);
  async function start() {
    setError('');
    setPhase('requesting');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      const timer = setTimeout(() => {
        if (r.state === 'recording') r.stop();
      }, 60000);
      r.onstop = () => {
        clearTimeout(timer);
        r.stream.getTracks().forEach((t) => t.stop());
        const audio = new Blob(chunks, { type: r.mimeType });
        if (audio.size && audio.size <= 900000) setClip(audio);
        else setError('Try a shorter recording.');
        setPhase('idle');
      };
      r.start();
      setPhase('recording');
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setError('Microphone unavailable. Type your request instead.');
      setPhase('idle');
    }
  }
  async function send() {
    if (!clip) return;
    setPhase('sending');
    setError('');
    try {
      onText(await voice({ ...scope, input: { audio: await clip.arrayBuffer() } }));
      setClip(undefined);
    } catch {
      setError('Transcription failed. Try again later or type your request.');
    } finally {
      setPhase('idle');
    }
  }
  return (
    <div>
      <p className="muted">
        Record up to 60 seconds. Transcribe sends your recording to AssemblyAI and replaces the request above.
      </p>
      {clip ? (
        <>
          <audio controls ref={player} />
          <div className="actions">
            <button type="button" disabled={phase !== 'idle'} onClick={() => void send()}>
              {phase === 'sending' ? 'Transcribing…' : 'Transcribe'}
            </button>
            <button type="button" disabled={phase !== 'idle'} onClick={() => setClip(undefined)}>
              Discard
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          disabled={phase === 'requesting'}
          onClick={() => (phase === 'recording' ? recorder.current?.stop() : void start())}
        >
          {phase === 'recording' ? 'Stop recording' : 'Record voice note'}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

interface Recognition {
  lang: string;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: () => void;
  onend: () => void;
  start(): void;
  abort(): void;
  stop(): void;
}
type RecognitionConstructor = new () => Recognition;

export function Dictation({ onText }: { onText: (text: string) => void }) {
  const browser = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const current = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  useEffect(
    () => () => {
      const session = current.current;
      current.current = null;
      session?.abort();
    },
    [],
  );
  if (!Speech) return <p className="muted">Type a request or use your keyboard’s microphone to dictate.</p>;
  function toggle() {
    if (current.current) {
      current.current.stop();
      return;
    }
    if (!Speech) return;
    setError('');
    try {
      const session = new Speech();
      current.current = session;
      session.lang = navigator.language;
      session.onresult = (e) => {
        const text = e.results[0]?.[0]?.transcript.trim();
        if (current.current === session && text) onText(text.slice(0, 2000));
      };
      session.onerror = () => {
        if (current.current === session)
          setError('Dictation unavailable. Type your request or use the keyboard microphone.');
      };
      session.onend = () => {
        if (current.current === session) {
          current.current = null;
          setListening(false);
        }
      };
      session.start();
      setListening(true);
    } catch {
      current.current = null;
      setListening(false);
      setError('Microphone unavailable. Type your request instead.');
    }
  }
  return (
    <div>
      <p className="muted">
        Browser dictation replaces the request, title and description. Your browser may send speech to its recognition
        service.
      </p>
      <button type="button" onClick={toggle}>
        {listening ? 'Stop listening' : 'Dictate task'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
