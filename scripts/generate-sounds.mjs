#!/usr/bin/env node
/**
 * Synthesizes Rectuzzle's original UI sound effects as 44.1 kHz 16-bit mono WAV.
 *
 * Every sample is computed here from plain sine/triangle oscillators and
 * envelopes: no recordings, samples or third-party audio are used, so the
 * output is original work owned by the project (see assets/sounds/LICENSE.txt).
 *
 * Usage: node scripts/generate-sounds.mjs   (writes into assets/sounds/)
 */
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

function render(durationSec, fn) {
  const n = Math.round(durationSec * RATE);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = fn(i / RATE);
  return out;
}

const sine = (f, t) => Math.sin(2 * Math.PI * f * t);
const tri = (f, t) => (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * t));

/** Attack/decay envelope: short linear attack, exponential decay. */
function env(t, attack, decay) {
  if (t < 0) return 0;
  if (t < attack) return t / attack;
  return Math.exp(-(t - attack) / decay);
}

/** A soft "note": triangle + a touch of octave sine, starting at `start`. */
function note(t, start, freq, { attack = 0.004, decay = 0.08, glide = 0 } = {}) {
  const lt = t - start;
  if (lt < 0) return 0;
  const f = freq * (1 + glide * lt);
  return env(lt, attack, decay) * (0.75 * tri(f, lt) + 0.25 * sine(f * 2, lt));
}

function finish(samples, peak) {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  const gain = max > 0 ? peak / max : 0;
  // 3 ms fade-out so the last sample is silent (no click).
  const fade = Math.round(0.003 * RATE);
  const pcm = Buffer.alloc(44 + samples.length * 2);
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(36 + samples.length * 2, 4);
  pcm.write('WAVE', 8);
  pcm.write('fmt ', 12);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(RATE, 24);
  pcm.writeUInt32LE(RATE * 2, 28);
  pcm.writeUInt16LE(2, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => {
    const tail = samples.length - i;
    const f = tail < fade ? tail / fade : 1;
    const v = Math.max(-1, Math.min(1, s * gain * f));
    pcm.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  });
  return pcm;
}

const sounds = {
  // Button tap: a tiny, soft wooden "tick".
  'rectuzzle_tap.wav': [
    render(0.06, (t) => note(t, 0, 1320, { attack: 0.0015, decay: 0.014 }) +
      0.4 * note(t, 0, 660, { attack: 0.0015, decay: 0.02 })),
    0.6,
  ],
  // Rejected placement: two short, low, slightly falling "bonks".
  'rectuzzle_reject.wav': [
    render(0.26, (t) =>
      note(t, 0, 220, { decay: 0.045, glide: -0.6 }) +
      note(t, 0.1, 185, { decay: 0.06, glide: -0.6 })),
    0.7,
  ],
  // Endless time up: a gentle three-step descending chime.
  'rectuzzle_timeup.wav': [
    render(0.95, (t) =>
      note(t, 0, 659.25, { decay: 0.12 }) +
      note(t, 0.16, 523.25, { decay: 0.12 }) +
      note(t, 0.32, 392.0, { decay: 0.22 }) +
      0.5 * note(t, 0.32, 196.0, { decay: 0.25 })),
    0.75,
  ],
};

for (const [name, [samples, peak]] of Object.entries(sounds)) {
  writeFileSync(join(OUT, name), finish(samples, peak));
  console.log(`wrote assets/sounds/${name} (${(samples.length / RATE).toFixed(2)}s)`);
}
