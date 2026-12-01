import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resample, wavFromMono } from './recordWav.ts';

test('reply audio: a mono 16-bit WAV at 22.05 kHz', async () => {
  const wav = wavFromMono(new Float32Array([0, 1, -1, 2]));
  const v = new DataView(await wav.arrayBuffer());
  assert.equal(wav.size, 44 + 8);
  assert.equal(v.getUint16(22, true), 1);          // mono
  assert.equal(v.getUint32(24, true), 22050);
  assert.equal(v.getUint16(34, true), 16);
  assert.deepEqual([46, 48, 50].map((o) => v.getInt16(o, true)), [32767, -32767, 32767]); // clipped
});

test('reply audio: resampling keeps the length in proportion', () => {
  assert.equal(resample(new Float32Array(44100), 44100, 22050).length, 22050);
});
