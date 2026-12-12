#!/usr/bin/env node
/**
 * Builds Rectuzzle's sound effects from one source sound, so they all share
 * the same timbre as the removal sound the player liked.
 *
 * Source: assets/sounds/minimize_002.wav (Kenney "Interface Sounds", CC0 1.0).
 * Every other sound is a derivative made here by speeding up / slowing down
 * (pitch shift), reversing, trimming and layering that source. No other audio
 * is used. See assets/sounds/LICENSE.txt.
 *
 * Usage: node scripts/generate-sounds.mjs   (writes into assets/sounds/)
 */
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

/** Reads a 16-bit PCM WAV and returns mono samples in [-1, 1]. */
function readWav(path) {
  const buf = readFileSync(path);
  let offset = 12;
  let channels = 1;
  while (offset < buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === 'fmt ') channels = buf.readUInt16LE(offset + 10);
    if (id === 'data') {
      const frames = size / 2 / channels;
      const out = new Float32Array(frames);
      for (let i = 0; i < frames; i += 1) {
        let sum = 0;
        for (let c = 0; c < channels; c += 1) {
          sum += buf.readInt16LE(offset + 8 + (i * channels + c) * 2) / 32768;
        }
        out[i] = sum / channels;
      }
      return out;
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error(`no data chunk in ${path}`);
}

/** Pitch shift by playing faster (>1, higher and shorter) or slower (<1). */
function speed(src, factor) {
  const n = Math.floor(src.length / factor);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const pos = i * factor;
    const j = Math.floor(pos);
    const frac = pos - j;
    out[i] = (src[j] ?? 0) * (1 - frac) + (src[j + 1] ?? 0) * frac;
  }
  return out;
}

const reverse = (src) => Float32Array.from(src).reverse();

/** Keeps the first `seconds`, with short fades so nothing clicks. */
function trim(src, seconds, fadeIn = 0.002, fadeOut = 0.02) {
  const n = Math.min(src.length, Math.round(seconds * RATE));
  const out = src.slice(0, n);
  const fi = Math.round(fadeIn * RATE);
  const fo = Math.min(n, Math.round(fadeOut * RATE));
  for (let i = 0; i < fi && i < n; i += 1) out[i] *= i / fi;
  for (let i = 0; i < fo; i += 1) out[n - 1 - i] *= i / fo;
  return out;
}

/** Layers parts: [[samples, startSeconds, gain], ...]. */
function mix(parts) {
  const len = Math.max(...parts.map(([s, t]) => Math.round(t * RATE) + s.length));
  const out = new Float32Array(len);
  for (const [s, t, gain = 1] of parts) {
    const start = Math.round(t * RATE);
    for (let i = 0; i < s.length; i += 1) out[start + i] += s[i] * gain;
  }
  return out;
}

function peakOf(samples) {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  return max;
}

function writeWav(name, samples, peak) {
  const gain = peak / peakOf(samples);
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
  writeFileSync(join(DIR, name), pcm);
  console.log(`wrote assets/sounds/${name} (${(samples.length / RATE).toFixed(2)}s)`);
}

const src = readWav(join(DIR, 'minimize_002.wav'));
const PEAK = peakOf(src);
const semis = (n) => 2 ** (n / 12);
const up = reverse(src); // the removal sound played backwards: a rising "pop in"

// Placement: the removal sound reversed and a little higher, so placing and
// removing feel like a matched pair (rise in / fall out).
writeWav('rectuzzle_place.wav', trim(speed(up, semis(2)), 0.25, 0.004, 0.01), PEAK);

// Rejected placement: two short, lower copies of the removal sound.
const low = trim(speed(src, semis(-6)), 0.1);
writeWav('rectuzzle_reject.wav', mix([[low, 0], [low, 0.11, 0.85]]), PEAK * 0.85);

// Button tap: just the tiny first bit of the removal sound, a bit higher.
writeWav('rectuzzle_tap.wav', trim(speed(src, semis(3)), 0.045, 0.001, 0.025), PEAK * 0.8);

// Classic level complete: three rising "pop in"s (major arpeggio) and a final
// removal-style tail on top.
const pop = (n) => trim(speed(up, semis(n)), 0.3, 0.004, 0.01);
writeWav(
  'rectuzzle_complete.wav',
  mix([
    [pop(0), 0],
    [pop(4), 0.12],
    [pop(7), 0.24],
    [speed(src, semis(12)), 0.24 + pop(7).length / RATE, 0.6],
  ]),
  PEAK,
);

// Endless puzzle solved: a shorter two-step rise.
writeWav('rectuzzle_endless_complete.wav', mix([[pop(0), 0], [pop(5), 0.11]]), PEAK);

// Endless time up: three falling removal sounds, each lower than the last.
writeWav(
  'rectuzzle_timeup.wav',
  mix([
    [speed(src, semis(0)), 0],
    [speed(src, semis(-3)), 0.2],
    [speed(src, semis(-7)), 0.4],
  ]),
  PEAK,
);
