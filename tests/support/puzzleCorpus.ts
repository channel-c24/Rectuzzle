import type { Clue, Puzzle, Rect } from '../../src/domain/types';
import { isWithinBoard } from '../../src/domain/geometry';
import { solvePuzzle, type SolverResult } from './puzzleSolver';

export const MIN_RECT_AREA = 2;

/**
 * Every generated candidate is audited with the same deterministic node budget.
 * The M7.1 catalog audit peaked at 8 nodes per puzzle, so this leaves a large
 * safety margin while still failing loudly instead of accepting an unproven
 * candidate.
 */
export const UNIQUENESS_NODE_BUDGET = 100_000;
const MAX_REPLACEMENT_PROBES = 200;

export interface Tier {
  readonly prefix: string;
  readonly size: number;
  readonly count: number;
  readonly startLevel: number;
  readonly minRects: number;
  readonly maxRects: number;
  readonly minShapes: number;
  readonly genMinArea: number;
  readonly maxArea2Fraction: number;
  readonly minDistinctCounts: number;
  readonly minDistinctClues: number;
  readonly tierMaxClue: number;
  readonly minMeanArea: number;
  readonly seed: number;
}

export const TIERS: readonly Tier[] = [
  {
    prefix: '4x4',
    size: 4,
    count: 4,
    startLevel: 1,
    minRects: 4,
    maxRects: 6,
    minShapes: 6,
    genMinArea: 2,
    maxArea2Fraction: 0.35,
    minDistinctCounts: 3,
    minDistinctClues: 4,
    tierMaxClue: 8,
    minMeanArea: 2.75,
    seed: 0x4a4a0001,
  },
  {
    prefix: '5x5',
    size: 5,
    count: 6,
    startLevel: 5,
    minRects: 5,
    maxRects: 9,
    minShapes: 8,
    genMinArea: 2,
    maxArea2Fraction: 0.25,
    minDistinctCounts: 4,
    minDistinctClues: 6,
    tierMaxClue: 10,
    minMeanArea: 3.0,
    seed: 0x5a5a0001,
  },
  {
    prefix: '6x6',
    size: 6,
    count: 10,
    startLevel: 11,
    minRects: 6,
    maxRects: 12,
    minShapes: 10,
    genMinArea: 3,
    maxArea2Fraction: 0,
    minDistinctCounts: 5,
    minDistinctClues: 8,
    tierMaxClue: 15,
    minMeanArea: 3.0,
    seed: 0x6a6a0001,
  },
  {
    prefix: '7x7',
    size: 7,
    count: 10,
    startLevel: 21,
    minRects: 8,
    maxRects: 16,
    minShapes: 12,
    genMinArea: 3,
    maxArea2Fraction: 0,
    minDistinctCounts: 5,
    minDistinctClues: 10,
    tierMaxClue: 20,
    minMeanArea: 3.0,
    seed: 0x7a7a0001,
  },
];

const POOL_LIMIT = 4000;
const MAX_ATTEMPTS = 200000;

function rectArea(rect: Rect): number {
  return rect.width * rect.height;
}

function shapeOf(rect: Rect): string {
  return `${rect.height}x${rect.width}`;
}

interface Rng {
  nextUint(): number;
  nextInt(bound: number): number;
}

function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const nextUint = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  return {
    nextUint,
    nextInt: (bound: number): number => nextUint() % bound,
  };
}

function verticalCuts(rect: Rect, minArea: number): number[] {
  const cuts: number[] = [];
  for (let offset = 1; offset < rect.width; offset++) {
    if (offset * rect.height >= minArea && (rect.width - offset) * rect.height >= minArea) {
      cuts.push(offset);
    }
  }
  return cuts;
}

function horizontalCuts(rect: Rect, minArea: number): number[] {
  const cuts: number[] = [];
  for (let offset = 1; offset < rect.height; offset++) {
    if (offset * rect.width >= minArea && (rect.height - offset) * rect.width >= minArea) {
      cuts.push(offset);
    }
  }
  return cuts;
}

interface SplitOption {
  readonly index: number;
  readonly axis: 'vertical' | 'horizontal';
  readonly cuts: readonly number[];
}

function buildPartition(size: number, target: number, minArea: number, rng: Rng): Rect[] | null {
  let leaves: Rect[] = [{ row: 0, col: 0, width: size, height: size }];

  while (leaves.length < target) {
    const options: SplitOption[] = [];
    leaves.forEach((rect, index) => {
      const vertical = verticalCuts(rect, minArea);
      if (vertical.length > 0) {
        options.push({ index, axis: 'vertical', cuts: vertical });
      }
      const horizontal = horizontalCuts(rect, minArea);
      if (horizontal.length > 0) {
        options.push({ index, axis: 'horizontal', cuts: horizontal });
      }
    });

    if (options.length === 0) {
      return null;
    }

    const option = options[rng.nextInt(options.length)]!;
    const rect = leaves[option.index]!;
    const offset = option.cuts[rng.nextInt(option.cuts.length)]!;

    const parts: Rect[] =
      option.axis === 'vertical'
        ? [
            { row: rect.row, col: rect.col, width: offset, height: rect.height },
            { row: rect.row, col: rect.col + offset, width: rect.width - offset, height: rect.height },
          ]
        : [
            { row: rect.row, col: rect.col, width: rect.width, height: offset },
            { row: rect.row + offset, col: rect.col, width: rect.width, height: rect.height - offset },
          ];

    leaves = [...leaves.slice(0, option.index), ...parts, ...leaves.slice(option.index + 1)];
  }

  return leaves;
}

type PointMap = (row: number, col: number) => readonly [number, number];

function symmetries(size: number): readonly PointMap[] {
  return [
    (row, col) => [row, col],
    (row, col) => [col, size - 1 - row],
    (row, col) => [size - 1 - row, size - 1 - col],
    (row, col) => [size - 1 - col, row],
    (row, col) => [row, size - 1 - col],
    (row, col) => [size - 1 - row, col],
    (row, col) => [col, row],
    (row, col) => [size - 1 - col, size - 1 - row],
  ];
}

function transformRect(rect: Rect, map: PointMap): Rect {
  const a = map(rect.row, rect.col);
  const b = map(rect.row + rect.height - 1, rect.col + rect.width - 1);
  return {
    row: Math.min(a[0], b[0]),
    col: Math.min(a[1], b[1]),
    width: Math.abs(a[1] - b[1]) + 1,
    height: Math.abs(a[0] - b[0]) + 1,
  };
}

function sortRects(rects: readonly Rect[]): Rect[] {
  return [...rects].sort(
    (a, b) => a.row - b.row || a.col - b.col || a.width - b.width || a.height - b.height,
  );
}

function rectListKey(rects: readonly Rect[]): string {
  return sortRects(rects)
    .map((rect) => `${rect.row},${rect.col},${rect.width},${rect.height}`)
    .join('|');
}

/**
 * Square-only. The catalog generator and its tests rely on the eight square
 * symmetries (rotations plus transpose). Rectangular boards must use
 * canonicalRectsForBoard instead.
 */
export function canonicalRects(rects: readonly Rect[], size: number): Rect[] {
  let bestKey = '';
  let best: Rect[] = [];
  for (const map of symmetries(size)) {
    const transformed = sortRects(rects.map((rect) => transformRect(rect, map)));
    const key = rectListKey(transformed);
    if (bestKey === '' || key < bestKey) {
      bestKey = key;
      best = transformed;
    }
  }
  return best;
}

/**
 * Square-only. The output is intentionally unprefixed so the existing
 * 30-puzzle corpus and generator keep their exact historical keys. Use
 * canonicalKeyForBoard for dimension-aware keys.
 */
export function canonicalKey(rects: readonly Rect[], size: number): string {
  return rectListKey(canonicalRects(rects, size));
}

/**
 * The four D2 symmetries that preserve a width x height board: identity,
 * left-right mirror, top-bottom mirror and 180-degree rotation. Rotations by
 * 90/270 degrees and transpose are deliberately excluded because they do not
 * map an arbitrary rectangular board onto itself.
 */
function boardSymmetries(width: number, height: number): readonly PointMap[] {
  return [
    (row, col) => [row, col],
    (row, col) => [row, width - 1 - col],
    (row, col) => [height - 1 - row, col],
    (row, col) => [height - 1 - row, width - 1 - col],
  ];
}

function assertBoardDimensions(width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    width < 1 ||
    !Number.isInteger(height) ||
    height < 1
  ) {
    throw new RangeError('Board width and height must be positive integers.');
  }
}

function assertRectsWithinBoard(
  rects: readonly Rect[],
  width: number,
  height: number,
): void {
  rects.forEach((rect, index) => {
    const hasIntegerCoordinates =
      Number.isInteger(rect.row) &&
      Number.isInteger(rect.col) &&
      Number.isInteger(rect.width) &&
      Number.isInteger(rect.height);

    if (!hasIntegerCoordinates || !isWithinBoard(width, height, rect)) {
      throw new RangeError(
        `Rectangle ${index + 1} does not fit within a ${width}x${height} board.`,
      );
    }
  });
}

/**
 * Canonicalizes rectangles on a width x height board. Square boards delegate
 * to the existing square canonicalization so their output stays unchanged;
 * rectangular boards use only the four D2 symmetries.
 */
export function canonicalRectsForBoard(
  rects: readonly Rect[],
  width: number,
  height: number,
): Rect[] {
  assertBoardDimensions(width, height);
  assertRectsWithinBoard(rects, width, height);

  if (width === height) {
    return canonicalRects(rects, width);
  }

  let bestKey = '';
  let best: Rect[] = [];
  for (const map of boardSymmetries(width, height)) {
    const transformed = sortRects(rects.map((rect) => transformRect(rect, map)));
    const key = rectListKey(transformed);
    if (bestKey === '' || key < bestKey) {
      bestKey = key;
      best = transformed;
    }
  }
  return best;
}

/**
 * Dimension-aware canonical key. The board dimensions are part of the identity
 * so identical rectangle lists on different boards never share a key.
 */
export function canonicalKeyForBoard(
  rects: readonly Rect[],
  width: number,
  height: number,
): string {
  return `${width}x${height}|${rectListKey(canonicalRectsForBoard(rects, width, height))}`;
}

export interface Candidate {
  readonly key: string;
  readonly rects: readonly Rect[];
  readonly count: number;
  readonly shapes: readonly string[];
  readonly clueValues: readonly number[];
  readonly area2Count: number;
  readonly area2Fraction: number;
  readonly maxClue: number;
  readonly meanArea: number;
}

function byKey(a: Candidate, b: Candidate): number {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

export function buildCandidates(tier: Tier): Candidate[] {
  const rng = createRng(tier.seed);
  const range = tier.maxRects - tier.minRects + 1;
  const byKeyMap = new Map<string, Candidate>();
  let attempts = 0;

  while (byKeyMap.size < POOL_LIMIT && attempts < MAX_ATTEMPTS) {
    const target = tier.minRects + (attempts % range);
    attempts += 1;

    const partition = buildPartition(tier.size, target, tier.genMinArea, rng);
    if (partition === null) {
      continue;
    }

    const canonical = canonicalRects(partition, tier.size);
    const key = rectListKey(canonical);
    if (byKeyMap.has(key)) {
      continue;
    }

    const areas = canonical.map(rectArea);
    const area2Count = areas.filter((value) => value === 2).length;
    const area2Fraction = area2Count / canonical.length;
    if (area2Fraction > tier.maxArea2Fraction) {
      continue;
    }

    const shapes = [...new Set(canonical.map(shapeOf))];
    if (shapes.length < 2) {
      continue;
    }

    const clueValues = [...new Set(areas)].sort((a, b) => a - b);
    byKeyMap.set(key, {
      key,
      rects: canonical,
      count: canonical.length,
      shapes,
      clueValues,
      area2Count,
      area2Fraction,
      maxClue: Math.max(...areas),
      meanArea: areas.reduce((total, value) => total + value, 0) / canonical.length,
    });
  }

  if (byKeyMap.size === 0) {
    throw new Error(`Corpus generation failed: no candidates for ${tier.prefix}.`);
  }

  return [...byKeyMap.values()].sort(byKey);
}

const candidateCache = new Map<string, Candidate[]>();

function candidatesFor(tier: Tier): Candidate[] {
  const cached = candidateCache.get(tier.prefix);
  if (cached) {
    return cached;
  }
  const built = buildCandidates(tier);
  candidateCache.set(tier.prefix, built);
  return built;
}

export function selectCandidates(tier: Tier, candidates: readonly Candidate[]): Candidate[] {
  const perCountCap = Math.ceil(tier.count / 2);
  const selected: Candidate[] = [];
  const used = new Set<string>();
  const perCount = new Map<number, number>();
  const clueValues = new Set<number>();
  const shapes = new Set<string>();
  let tierMaxClueMet = false;

  const canAdd = (candidate: Candidate): boolean =>
    selected.length < tier.count &&
    !used.has(candidate.key) &&
    (perCount.get(candidate.count) ?? 0) < perCountCap;

  const add = (candidate: Candidate): void => {
    used.add(candidate.key);
    selected.push(candidate);
    perCount.set(candidate.count, (perCount.get(candidate.count) ?? 0) + 1);
    for (const value of candidate.clueValues) {
      clueValues.add(value);
    }
    for (const shape of candidate.shapes) {
      shapes.add(shape);
    }
    if (candidate.maxClue >= tier.tierMaxClue) {
      tierMaxClueMet = true;
    }
  };

  const score = (candidate: Candidate): number => {
    if (!tierMaxClueMet && candidate.maxClue >= tier.tierMaxClue) {
      return 1_000_000 + candidate.clueValues.length;
    }
    const newClues = candidate.clueValues.reduce(
      (total, value) => total + (clueValues.has(value) ? 0 : 1),
      0,
    );
    const newShapes = candidate.shapes.reduce(
      (total, shape) => total + (shapes.has(shape) ? 0 : 1),
      0,
    );
    return newClues * 5 + newShapes * 2;
  };

  const bestFor = (predicate: (candidate: Candidate) => boolean): Candidate | null => {
    let best: Candidate | null = null;
    let bestScore = -1;
    for (const candidate of candidates) {
      if (!canAdd(candidate) || !predicate(candidate)) {
        continue;
      }
      const candidateScore = score(candidate);
      if (
        candidateScore > bestScore ||
        (candidateScore === bestScore && best !== null && candidate.key < best.key)
      ) {
        bestScore = candidateScore;
        best = candidate;
      }
    }
    return best;
  };

  const availableCounts = [...new Set(candidates.map((candidate) => candidate.count))].sort(
    (a, b) => a - b,
  );
  for (const count of availableCounts) {
    if (perCount.size >= tier.minDistinctCounts) {
      break;
    }
    if (perCount.has(count)) {
      continue;
    }
    const candidate = bestFor((entry) => entry.count === count);
    if (candidate) {
      add(candidate);
    }
  }

  while (selected.length < tier.count) {
    const candidate = bestFor(() => true);
    if (!candidate) {
      break;
    }
    add(candidate);
  }

  if (selected.length !== tier.count) {
    throw new Error(
      `Corpus generation failed: ${tier.prefix} selected ${selected.length} of ${tier.count}.`,
    );
  }
  if (perCount.size < tier.minDistinctCounts) {
    throw new Error(
      `Corpus generation failed: ${tier.prefix} only ${perCount.size} distinct rectangle counts (need ${tier.minDistinctCounts}).`,
    );
  }
  if (shapes.size < tier.minShapes) {
    throw new Error(
      `Corpus generation failed: ${tier.prefix} only ${shapes.size} distinct shapes (need ${tier.minShapes}).`,
    );
  }
  if (clueValues.size < tier.minDistinctClues) {
    throw new Error(
      `Corpus generation failed: ${tier.prefix} only ${clueValues.size} distinct clue values (need ${tier.minDistinctClues}).`,
    );
  }
  const tierMaxClue = Math.max(...selected.map((candidate) => candidate.maxClue));
  if (tierMaxClue < tier.tierMaxClue) {
    throw new Error(
      `Corpus generation failed: ${tier.prefix} max clue ${tierMaxClue} (need ${tier.tierMaxClue}).`,
    );
  }
  const totalRectangles = selected.reduce((total, candidate) => total + candidate.count, 0);
  const totalArea = selected.reduce(
    (total, candidate) => total + candidate.count * candidate.meanArea,
    0,
  );
  const meanArea = totalArea / totalRectangles;
  if (meanArea < tier.minMeanArea - 1e-9) {
    throw new Error(
      `Corpus generation failed: ${tier.prefix} mean area ${meanArea.toFixed(3)} (need ${tier.minMeanArea}).`,
    );
  }

  return selected;
}

function difficultyOrder(a: Candidate, b: Candidate): number {
  if (a.count !== b.count) {
    return b.count - a.count;
  }
  if (a.area2Count !== b.area2Count) {
    return b.area2Count - a.area2Count;
  }
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

export function orderedSelection(tier: Tier, candidates: readonly Candidate[]): Candidate[] {
  const ordered = [...selectCandidates(tier, candidates)].sort(difficultyOrder);
  const used = new Set(ordered.map((candidate) => candidate.key));
  let repaired = false;

  // Replace in place so the existing ID slot and selection order are stable.
  // Only candidates classified as `multiple` are replaced; unknown/none/
  // malformed outcomes throw inside requireUniqueCandidate.
  for (let index = 0; index < ordered.length; index += 1) {
    const candidate = ordered[index]!;
    if (requireUniqueCandidate(tier, candidate)) {
      continue;
    }

    const replacement = findUniqueReplacement(tier, candidates, ordered, index, used);
    if (replacement === null) {
      throw new Error(
        `Corpus generation failed: ${tier.prefix} candidate ${candidate.key} is not unique and no deterministic same-count replacement satisfies the tier constraints.`,
      );
    }

    ordered[index] = replacement;
    used.delete(candidate.key);
    used.add(replacement.key);
    repaired = true;
  }

  if (repaired) {
    const violations = tierSelectionViolations(tier, ordered);
    if (violations.length > 0) {
      throw new Error(
        `Corpus generation failed after uniqueness repair: ${tier.prefix} ${violations.join('; ')}.`,
      );
    }
  }

  return ordered;
}

export function selectPartitions(
  tier: Tier,
  candidates: readonly Candidate[],
): readonly (readonly Rect[])[] {
  return orderedSelection(tier, candidates).map((candidate) => candidate.rects);
}

function clueFor(rect: Rect): Clue {
  return {
    row: rect.row + Math.floor((rect.height - 1) / 2),
    col: rect.col + Math.floor((rect.width - 1) / 2),
    value: rectArea(rect),
  };
}

export function toPuzzle(rects: readonly Rect[], id: string, size: number): Puzzle {
  const solution = sortRects(rects);
  const clues = solution.map(clueFor).sort((a, b) => a.row - b.row || a.col - b.col);
  return { version: 1, id, width: size, height: size, clues, solution };
}

export function isProvenUniqueResult(result: SolverResult): boolean {
  return (
    result.classification === 'unique' &&
    result.exhaustive === true &&
    result.proven === true &&
    result.budgetExhausted === false &&
    result.solutionCount === 1
  );
}

export interface UniquenessAudit {
  readonly result: SolverResult;
  readonly accepted: boolean;
}

const uniquenessCache = new Map<string, UniquenessAudit>();

function uniquenessCacheKey(tier: Tier, candidate: Candidate): string {
  return `${tier.prefix}|${candidate.key}`;
}

/**
 * Audits one canonical candidate with the M7.1 solver. The cache key contains
 * both the tier prefix and the canonical rectangle key, so entries can never
 * collide across tiers or candidate definitions within a generator process.
 */
export function auditCandidateUniqueness(tier: Tier, candidate: Candidate): UniquenessAudit {
  const cacheKey = uniquenessCacheKey(tier, candidate);
  const cached = uniquenessCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const puzzle = toPuzzle(candidate.rects, `audit-${tier.prefix}`, tier.size);
  const result = solvePuzzle(puzzle, { nodeBudget: UNIQUENESS_NODE_BUDGET });
  const audit: UniquenessAudit = { result, accepted: isProvenUniqueResult(result) };
  uniquenessCache.set(cacheKey, audit);
  return audit;
}

/**
 * Returns true only for a proven-unique candidate. `multiple` is a normal
 * rejection that the repair path may replace. `unknown` stops generation so a
 * budget problem is never mistaken for a solution; `none` and `malformed` are
 * generator invariant failures because every candidate is built from a valid
 * partition.
 */
function requireUniqueCandidate(tier: Tier, candidate: Candidate): boolean {
  const audit = auditCandidateUniqueness(tier, candidate);
  const { result } = audit;

  if (result.classification === 'multiple') {
    return false;
  }
  if (result.classification === 'unknown') {
    throw new Error(
      `Corpus generation stopped: ${tier.prefix} candidate ${candidate.key} exhausted the ${UNIQUENESS_NODE_BUDGET}-node uniqueness budget after ${result.nodes} nodes.`,
    );
  }
  if (result.classification === 'none' || result.classification === 'malformed') {
    throw new Error(
      `Corpus generation invariant failed: ${tier.prefix} candidate ${candidate.key} was classified ${result.classification}. ${result.errors.join(' ')}`,
    );
  }
  if (audit.accepted) {
    return true;
  }
  throw new Error(
    `Corpus generation invariant failed: ${tier.prefix} candidate ${candidate.key} was classified unique without an exhaustive proof.`,
  );
}

function tierSelectionViolations(tier: Tier, selected: readonly Candidate[]): string[] {
  const violations: string[] = [];

  if (selected.length !== tier.count) {
    violations.push(`selected ${selected.length} of ${tier.count}`);
  }

  const perCountCap = Math.ceil(tier.count / 2);
  const perCount = new Map<number, number>();
  const clueValues = new Set<number>();
  const shapes = new Set<string>();

  for (const candidate of selected) {
    perCount.set(candidate.count, (perCount.get(candidate.count) ?? 0) + 1);
    for (const value of candidate.clueValues) {
      clueValues.add(value);
    }
    for (const shape of candidate.shapes) {
      shapes.add(shape);
    }
  }

  for (const [count, usage] of perCount) {
    if (usage > perCountCap) {
      violations.push(`count ${count} used ${usage} times (cap ${perCountCap})`);
    }
  }
  if (perCount.size < tier.minDistinctCounts) {
    violations.push(
      `only ${perCount.size} distinct rectangle counts (need ${tier.minDistinctCounts})`,
    );
  }
  if (shapes.size < tier.minShapes) {
    violations.push(`only ${shapes.size} distinct shapes (need ${tier.minShapes})`);
  }
  if (clueValues.size < tier.minDistinctClues) {
    violations.push(`only ${clueValues.size} distinct clue values (need ${tier.minDistinctClues})`);
  }

  const tierMaxClue = selected.reduce((max, candidate) => Math.max(max, candidate.maxClue), 0);
  if (tierMaxClue < tier.tierMaxClue) {
    violations.push(`max clue ${tierMaxClue} (need ${tier.tierMaxClue})`);
  }

  const totalRectangles = selected.reduce((total, candidate) => total + candidate.count, 0);
  const totalArea = selected.reduce(
    (total, candidate) => total + candidate.count * candidate.meanArea,
    0,
  );
  const meanArea = totalRectangles === 0 ? 0 : totalArea / totalRectangles;
  if (meanArea < tier.minMeanArea - 1e-9) {
    violations.push(`mean area ${meanArea.toFixed(3)} (need ${tier.minMeanArea})`);
  }

  return violations;
}

function replacementScore(
  tier: Tier,
  remaining: readonly Candidate[],
  candidate: Candidate,
): number {
  const clueValues = new Set<number>();
  const shapes = new Set<string>();
  let tierMaxClueMet = false;

  for (const entry of remaining) {
    for (const value of entry.clueValues) {
      clueValues.add(value);
    }
    for (const shape of entry.shapes) {
      shapes.add(shape);
    }
    if (entry.maxClue >= tier.tierMaxClue) {
      tierMaxClueMet = true;
    }
  }

  if (!tierMaxClueMet && candidate.maxClue >= tier.tierMaxClue) {
    return 1_000_000 + candidate.clueValues.length;
  }

  const newClues = candidate.clueValues.reduce(
    (total, value) => total + (clueValues.has(value) ? 0 : 1),
    0,
  );
  const newShapes = candidate.shapes.reduce(
    (total, shape) => total + (shapes.has(shape) ? 0 : 1),
    0,
  );
  return newClues * 5 + newShapes * 2;
}

function rankedReplacements(
  tier: Tier,
  candidates: readonly Candidate[],
  remaining: readonly Candidate[],
  original: Candidate,
  used: ReadonlySet<string>,
  sameArea2: boolean,
): Candidate[] {
  const ranked = candidates
    .filter(
      (candidate) =>
        candidate.count === original.count &&
        !used.has(candidate.key) &&
        (candidate.area2Count === original.area2Count) === sameArea2,
    )
    .map((candidate) => ({
      candidate,
      score: replacementScore(tier, remaining, candidate),
    }));

  ranked.sort((a, b) => {
    if (a.score !== b.score) {
      return b.score - a.score;
    }
    return a.candidate.key < b.candidate.key ? -1 : a.candidate.key > b.candidate.key ? 1 : 0;
  });

  return ranked.map((entry) => entry.candidate);
}

/**
 * Deterministically searches the existing candidate pool for a proven-unique
 * replacement with the same rectangle count, preferring the same area-2 count.
 * Candidates are ranked with the generator's own selection score and a
 * canonical-key tie-break; the whole trial selection must still satisfy every
 * tier target.
 */
function findUniqueReplacement(
  tier: Tier,
  candidates: readonly Candidate[],
  ordered: readonly Candidate[],
  index: number,
  used: ReadonlySet<string>,
): Candidate | null {
  const original = ordered[index]!;
  const remaining = ordered.filter((_, current) => current !== index);
  const passes = [
    rankedReplacements(tier, candidates, remaining, original, used, true),
    rankedReplacements(tier, candidates, remaining, original, used, false),
  ];

  let probes = 0;
  for (const ranked of passes) {
    for (const candidate of ranked) {
      if (probes >= MAX_REPLACEMENT_PROBES) {
        return null;
      }
      probes += 1;

      if (!requireUniqueCandidate(tier, candidate)) {
        continue;
      }

      const trial = [...ordered];
      trial[index] = candidate;
      if (tierSelectionViolations(tier, trial).length === 0) {
        return candidate;
      }
    }
  }

  return null;
}

export function generatePuzzles(): Puzzle[] {
  const puzzles: Puzzle[] = [];

  for (const tier of TIERS) {
    const candidates = candidatesFor(tier);
    const ordered = orderedSelection(tier, candidates);
    let level = tier.startLevel;
    for (const candidate of ordered) {
      const puzzle = toPuzzle(
        candidate.rects,
        `${tier.prefix}-${String(level).padStart(3, '0')}`,
        tier.size,
      );
      const audit = auditCandidateUniqueness(tier, candidate);
      if (!audit.accepted) {
        throw new Error(
          `Corpus generation guard failed: ${puzzle.id} (${candidate.key}) is classified ${audit.result.classification}, not a proven unique solution.`,
        );
      }
      puzzles.push(puzzle);
      level += 1;
    }
  }

  return puzzles;
}
