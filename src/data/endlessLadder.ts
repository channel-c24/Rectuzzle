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

function shuffled<T>(values: readonly T[], rng: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    const temporary = result[index]!;
    result[index] = result[swapIndex]!;
    result[swapIndex] = temporary;
  }
  return result;
}

export function squareTier(puzzle: Puzzle): number {
  if (puzzle.width !== puzzle.height) {
    throw new RangeError('Rectangular boards are not supported in Endless yet.');
  }
  return puzzle.width;
}

function boardSizes(): number[] {
  return [...new Set(PUZZLES.map(squareTier))].sort((a, b) => a - b);
}

function minSizeForCycle(cycleIndex: number, sizes: readonly number[]): number {
  const clamped = Math.min(Math.max(cycleIndex, 0), sizes.length - 1);
  return sizes[clamped]!;
}

// Cycle 0 replays the bundled easy-to-hard order. Each later cycle drops the
// smallest board size, so difficulty never drops back to the easiest tier; the
// catalog repeats explicitly, reshuffled within a tier by the run seed.
function puzzlesForCycle(cycleIndex: number, seed: number, sizes: readonly number[]): Puzzle[] {
  const minSize = minSizeForCycle(cycleIndex, sizes);

  if (cycleIndex === 0) {
    return PUZZLES.filter((puzzle) => squareTier(puzzle) >= minSize);
  }

  const cycleSeed = (seed + Math.imul(cycleIndex, CYCLE_SEED_STEP)) >>> 0;
  const rng = createRng(cycleSeed);
  const result: Puzzle[] = [];
  for (const size of sizes) {
    if (size < minSize) {
      continue;
    }
    result.push(...shuffled(PUZZLES.filter((puzzle) => squareTier(puzzle) === size), rng));
  }
  return result;
}

function cycleLength(cycleIndex: number, sizes: readonly number[]): number {
  const minSize = minSizeForCycle(cycleIndex, sizes);
  return PUZZLES.reduce((total, puzzle) => total + (squareTier(puzzle) >= minSize ? 1 : 0), 0);
}

export function endlessPuzzleAt(ordinal: number, seed: number): Puzzle {
  const sizes = boardSizes();
  if (sizes.length === 0 || PUZZLES.length === 0) {
    throw new Error('Endless ladder requires at least one bundled puzzle.');
  }

  const normalizedSeed = normalizeEndlessSeed(seed);
  let remaining = normalizeOrdinal(ordinal);
  const lastCycleIndex = sizes.length - 1;

  for (let cycleIndex = 0; cycleIndex < lastCycleIndex; cycleIndex += 1) {
    const length = cycleLength(cycleIndex, sizes);
    if (remaining < length) {
      return puzzlesForCycle(cycleIndex, normalizedSeed, sizes)[remaining]!;
    }
    remaining -= length;
  }

  const tailLength = cycleLength(lastCycleIndex, sizes);
  const cycleIndex = lastCycleIndex + Math.floor(remaining / tailLength);
  const position = remaining % tailLength;
  return puzzlesForCycle(cycleIndex, normalizedSeed, sizes)[position]!;
}
