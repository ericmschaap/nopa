/**
 * Recording a short voice reply in the browser (013). Same format as a sender's message: mono
 * 16-bit WAV at 22.05 kHz, so every phone plays it without transcoding. Web only: the native
 * app gets replies with the App Store build.
 */
const SAMPLE_RATE = 22050;

type W = typeof globalThis & {
  MediaRecorder?: typeof MediaRecorder;
  OfflineAudioContext?: typeof OfflineAudioContext;
  webkitOfflineAudioContext?: typeof OfflineAudioContext;
};

export function canRecord(): boolean {
  const w = globalThis as W;
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && !!w.MediaRecorder
    && !!(w.OfflineAudioContext || w.webkitOfflineAudioContext);
}

export type Recording = { stop: () => void; done: Promise<{ wav: Blob; durationMs: number }> };

/** Start recording; it stops by itself after `maxSeconds`. */
export async function startRecording(maxSeconds: number): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());   // let go of the microphone
      resolve(new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || '' }));
    };
  });
  const timer = setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, maxSeconds * 1000);
  recorder.start();
  return {
    stop: () => { clearTimeout(timer); if (recorder.state !== 'inactive') recorder.stop(); },
    done: stopped.then(async (blob) => {
      clearTimeout(timer);
      const mono = await decodeToMono(blob, maxSeconds);
      if (mono.length < SAMPLE_RATE * 0.5) throw new Error('too short');
      return { wav: wavFromMono(mono), durationMs: Math.round((mono.length / SAMPLE_RATE) * 1000) };
    }),
  };
}

async function decodeToMono(blob: Blob, maxSeconds: number): Promise<Float32Array> {
  const w = globalThis as W;
  const OAC = (w.OfflineAudioContext || w.webkitOfflineAudioContext)!;
  const ctx = new OAC(1, SAMPLE_RATE, SAMPLE_RATE);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const n = buf.length;
  let mono: Float32Array = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels;
  }
  if (buf.sampleRate !== SAMPLE_RATE) mono = resample(mono, buf.sampleRate, SAMPLE_RATE);
  return mono.length > maxSeconds * SAMPLE_RATE ? mono.subarray(0, maxSeconds * SAMPLE_RATE) : mono;
}

export function resample(input: Float32Array, from: number, to: number): Float32Array {
  const ratio = from / to, m = Math.floor(input.length / ratio), out = new Float32Array(m);
  for (let j = 0; j < m; j++) {
    const x = j * ratio, x0 = Math.floor(x), x1 = Math.min(x0 + 1, input.length - 1);
    out[j] = input[x0] + (input[x1] - input[x0]) * (x - x0);
  }
  return out;
}

export function wavFromMono(f32: Float32Array): Blob {
  const n = f32.length, bytes = n * 2, buf = new ArrayBuffer(44 + bytes), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let k = 0; k < s.length; k++) v.setUint8(o + k, s.charCodeAt(k)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SAMPLE_RATE, true); v.setUint32(28, SAMPLE_RATE * 2, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, bytes, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, f32[i])) * 32767), true);
  return new Blob([buf], { type: 'audio/wav' });
}
