import type { Puzzle } from '../domain/types';
import { PUZZLES } from './index';

const CYCLE_SEED_STEP = 0x9e3779b9;

export function normalizeEndlessSeed(seed: number): number {
  return Number.isFinite(seed) ? seed >>> 0 : 0;
}

function normalizeOrdinal(ordinal: number): number {
  if (!Number.isFinite(ordinal)) {
    return 0;
  }
  const floored = Math.floor(ordinal);
  return floored > 0 ? floored : 0;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function squareTier(puzzle: Puzzle): number {
  if (puzzle.width !== puzzle.height) {
    throw new RangeError('Rectangular boards are not supported in Endless yet.');
  }
  return puzzle.width;
}

// Endless walks up the difficulty-ordered catalog: every puzzle in a run is
// drawn at random (from the run seed) near a target position that rises with
// each solved puzzle, so runs differ but always get harder. After the ramp it
// keeps drawing from the hardest part of the catalog.
export const ENDLESS_RAMP_LENGTH = 60;
const WINDOW_FRACTION = 0.04;
const TAIL_FRACTION = 0.15;
const MAX_ORDINAL = 20_000;

function pickIndex(ordinal: number, seed: number, length: number, previous: number): number {
  const progress = Math.min(1, ordinal / ENDLESS_RAMP_LENGTH);
  const center = Math.round(progress * (length - 1));
  const halfWindow = Math.max(
    1,
    Math.round(length * (progress < 1 ? WINDOW_FRACTION : TAIL_FRACTION)),
  );
  const low = Math.max(0, center - halfWindow);
  const high = Math.min(length - 1, progress < 1 ? center + halfWindow : length - 1);
  const rng = createRng((seed + Math.imul(ordinal + 1, CYCLE_SEED_STEP)) >>> 0);
  const span = high - low + 1;
  if (span === 1 || previous < low || previous > high) {
    return low + Math.floor(rng() * span);
  }
  // Skip the previous puzzle so the same board never shows twice in a row.
  const index = low + Math.floor(rng() * (span - 1));
  return index >= previous ? index + 1 : index;
}

// The order of a run depends on the board before it, so remember the run's
// sequence instead of recomputing it from the start for every puzzle.
let cachedSeed = -1;
let cachedLength = -1;
let cachedSequence: number[] = [];

function sequenceIndex(ordinal: number, seed: number, length: number): number {
  if (seed !== cachedSeed || length !== cachedLength) {
    cachedSeed = seed;
    cachedLength = length;
    cachedSequence = [];
  }
  while (cachedSequence.length <= ordinal) {
    const position = cachedSequence.length;
    const previous = position === 0 ? -1 : cachedSequence[position - 1]!;
    cachedSequence.push(length === 1 ? 0 : pickIndex(position, seed, length, previous));
  }
  return cachedSequence[ordinal]!;
}

export function endlessPuzzleAt(ordinal: number, seed: number): Puzzle {
  if (PUZZLES.length === 0) {
    throw new Error('Endless ladder requires at least one bundled puzzle.');
  }
  // No real run gets near this; the cap keeps a corrupt saved ordinal cheap.
  const capped = Math.min(normalizeOrdinal(ordinal), MAX_ORDINAL);
  const puzzle = PUZZLES[sequenceIndex(capped, normalizeEndlessSeed(seed), PUZZLES.length)]!;
  squareTier(puzzle);
  return puzzle;
}
