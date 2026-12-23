const maxBytes = 900000;
export function validateAudio(buffer: ArrayBuffer) {
  const b = new Uint8Array(buffer);
  const header = String.fromCharCode(...b.slice(0, 12));
  if (
    b.length < 12 ||
    b.length > maxBytes ||
    !(
      header.startsWith('\x1aE\xdf\xa3') ||
      header.startsWith('OggS') ||
      header.slice(4, 8) === 'ftyp' ||
      (header.startsWith('RIFF') && header.endsWith('WAVE')) ||
      header.startsWith('caff')
    )
  )
    throw new Error('Unsupported or oversized audio');
}
export async function downloadVoice(project: string, attachment: string, key: string) {
  if (!/^pho_att_[a-z0-9]{26}$/.test(attachment) || !key) throw new Error('Unavailable attachment');
  const r = await fetch(
    'https://api.photon.codes/v1/projects/' + encodeURIComponent(project) + '/attachments/' + attachment + '/content',
    {
      headers: { 'Authorization': 'Bearer ' + key, 'Photon-Version': '2026-07-01' },
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!r.ok || !r.body || Number(r.headers.get('content-length')) > maxBytes) throw new Error('Voice note unavailable');
  const reader = r.body.getReader(),
    data = new Uint8Array(maxBytes);
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > maxBytes) {
      await reader.cancel();
      throw new Error('Voice note too large');
    }
    data.set(value, size);
    size += value.length;
  }
  return data.buffer.slice(0, size);
}
export async function transcribe(key: string, audio: ArrayBuffer) {
  validateAudio(audio);
  async function call(path: string, body?: ArrayBuffer | string) {
    const r = await fetch('https://api.assemblyai.com/v2/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'authorization': key,
        'content-type': typeof body === 'string' ? 'application/json' : 'application/octet-stream',
      },
      body,
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    });
    if (!r.ok) throw new Error('Transcription unavailable');
    return (await r.json()) as Record<string, unknown>;
  }
  const { upload_url } = await call('upload', audio);
  if (typeof upload_url !== 'string' || !upload_url.startsWith('https://')) throw new Error('Upload failed');
  const { id } = await call(
    'transcript',
    JSON.stringify({ audio_url: upload_url, speech_models: ['universal-2'], audio_end_at: 60000 }),
  );
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]+$/.test(id)) throw new Error('Invalid job');
  for (let i = 0; i < 20; i++) {
    const result = await call('transcript/' + id);
    if (result.status === 'completed' && typeof result.text === 'string' && result.text.trim())
      return result.text.trim().slice(0, 2000);
    if (!['queued', 'processing'].includes(String(result.status))) break;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error('Transcription failed');
}
