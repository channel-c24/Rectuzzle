#!/usr/bin/env node
/**
 * Generates the bundled Classic puzzle catalog.
 *
 *   node scripts/generate-puzzles.mjs --count 100 --seed 2026 --prefix t
 *
 * Writes src/data/puzzles/classic.json (or --out). The same seed and count
 * always produce the same file. Every puzzle is proven to have exactly one
 * answer that can be reached by reasoning, without guessing. Puzzles are
 * ordered so boards grow from 5x5 to 12x12 and, inside each board size, from
 * the easiest to the hardest score.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRng, puzzleKey, tryGenerate } from './generator/core.ts';

function readArgs(argv) {
  const args = { count: 100, seed: 2026, prefix: 't', out: 'src/data/puzzles/classic.json' };
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index]?.replace(/^--/, '');
    const value = argv[index + 1];
    if (key === undefined || value === undefined || !(key in args)) {
      throw new Error(`Unknown or incomplete option: ${argv[index]}`);
    }
    args[key] = typeof args[key] === 'number' ? Number(value) : value;
  }
  return args;
}

/** Board sizes and how much of the ladder each one takes. */
const SIZE_WEIGHTS = [
  [5, 6],
  [6, 9],
  [7, 11],
  [8, 12],
  [9, 14],
  [10, 15],
  [11, 16],
  [12, 17],
];

function bucketCounts(count) {
  const total = SIZE_WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
  const counts = SIZE_WEIGHTS.map(([, weight]) => Math.floor((weight / total) * count));
  let missing = count - counts.reduce((sum, value) => sum + value, 0);
  for (let index = counts.length - 1; missing > 0; index = (index - 1 + counts.length) % counts.length) {
    counts[index] += 1;
    missing -= 1;
  }
  return counts;
}

function buildPool(size, wanted, rng, seen) {
  const pool = [];
  let attempts = 0;
  while (pool.length < wanted) {
    attempts += 1;
    if (attempts > wanted * 2000) {
      throw new Error(`Could not build a pool for ${size}x${size}.`);
    }
    const targetArea = 3 + Math.floor(rng() * 6); // 3..8
    const maxArea = Math.min(size * 2, Math.max(6, targetArea * 2));
    const puzzle = tryGenerate(size, rng, { maxArea, targetArea });
    if (puzzle === null) {
      continue;
    }
    const key = `${size}:${puzzleKey(puzzle)}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    pool.push(puzzle);
  }
  return pool.sort((a, b) => a.score - b.score);
}

function main() {
  const args = readArgs(process.argv.slice(2));
  if (!Number.isInteger(args.count) || args.count < SIZE_WEIGHTS.length || args.count > 9999) {
    throw new Error('--count must be an integer between 8 and 9999.');
  }
  const rng = createRng(args.seed);
  const counts = bucketCounts(args.count);
  const seen = new Set();
  const ladder = [];

  SIZE_WEIGHTS.forEach(([size], bucket) => {
    const needed = counts[bucket];
    const pool = buildPool(size, Math.max(needed * 6, 40), rng, seen);
    // Later sizes skip their easiest boards so the step to a bigger board
    // does not feel like a drop in difficulty.
    const low = 0.02 + (0.35 * bucket) / (SIZE_WEIGHTS.length - 1);
    const high = 0.97;
    for (let index = 0; index < needed; index += 1) {
      const fraction = needed === 1 ? 0.5 : index / (needed - 1);
      const position = Math.round((low + (high - low) * fraction) * (pool.length - 1));
      ladder.push(pool[position]);
    }
    process.stderr.write(
      `${size}x${size}: ${needed} puzzles (pool ${pool.length}), score ${pool[0].score.toFixed(1)}..${pool[pool.length - 1].score.toFixed(1)}\n`,
    );
  });

  const width = String(args.count).length < 3 ? 3 : String(args.count).length;
  const output = ladder.map((puzzle, index) => ({
    version: 1,
    id: `${args.prefix}-${String(index + 1).padStart(width, '0')}`,
    size: puzzle.width,
    difficulty: Math.round(puzzle.score * 10) / 10,
    clues: puzzle.clues,
    solution: puzzle.solution,
  }));

  const target = resolve(args.out);
  writeFileSync(target, `${JSON.stringify(output)}\n`);
  process.stderr.write(`Wrote ${output.length} puzzles to ${target}\n`);
}

main();
