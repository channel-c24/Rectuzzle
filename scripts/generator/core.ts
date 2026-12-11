/**
 * Offline Classic puzzle generator core.
 *
 * Pure, dependency-free logic shared by the CLI (`scripts/generate-puzzles.mjs`)
 * and the Jest checks. It builds a random rectangle partition, places one clue
 * in every rectangle, then rates the puzzle with a human-style logic solver.
 * A puzzle is accepted only when that solver reaches the full answer using
 * sound deductions, which also proves that the answer is unique.
 */

export interface GenRect {
  readonly row: number;
  readonly col: number;
  readonly width: number;
  readonly height: number;
}

export interface GenClue {
  readonly row: number;
  readonly col: number;
  readonly value: number;
}

export interface GenPuzzle {
  readonly width: number;
  readonly height: number;
  readonly clues: readonly GenClue[];
  readonly solution: readonly GenRect[];
}

export interface LogicStats {
  /** A clue with exactly one possible rectangle left. */
  readonly singles: number;
  /** Cells every remaining rectangle of a clue covers, removed from others. */
  readonly overlaps: number;
  /** A cell only one clue can still reach. */
  readonly hiddenCells: number;
  /** A rectangle ruled out by trying it and reaching a contradiction. */
  readonly trials: number;
  /** Number of passes of the simple rules (how long the chain of reasoning is). */
  readonly rounds: number;
  /** Mean number of rectangle choices per clue before any reasoning. */
  readonly meanInitialChoices: number;
}

export interface LogicResult {
  readonly solved: boolean;
  readonly stats: LogicStats;
  /** Rectangles in clue order when solved. */
  readonly rects: readonly GenRect[];
}

export const MIN_AREA = 2;

export type Rng = () => number;

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PartitionOptions {
  /** Largest rectangle area allowed. */
  readonly maxArea: number;
  /** Area the random choice leans towards. */
  readonly targetArea: number;
}

/**
 * Fills the board row by row: the first empty cell becomes the top-left corner
 * of a random rectangle. Returns null when a lone cell is trapped (retry).
 */
export function randomPartition(
  width: number,
  height: number,
  rng: Rng,
  options: PartitionOptions,
): GenRect[] | null {
  const taken = new Uint8Array(width * height);
  const rects: GenRect[] = [];

  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      if (taken[row * width + col] === 1) {
        continue;
      }

      const choices: { rect: GenRect; weight: number }[] = [];
      let maxWidth = 0;
      while (col + maxWidth < width && taken[row * width + col + maxWidth] === 0) {
        maxWidth += 1;
      }
      for (let w = 1; w <= maxWidth; w += 1) {
        for (let h = 1; row + h <= height; h += 1) {
          let free = true;
          for (let c = col; c < col + w; c += 1) {
            if (taken[(row + h - 1) * width + c] === 1) {
              free = false;
              break;
            }
          }
          if (!free) {
            break;
          }
          const area = w * h;
          if (area > options.maxArea) {
            break;
          }
          if (area < MIN_AREA) {
            continue;
          }
          const distance = Math.abs(area - options.targetArea);
          // Very long thin strips are allowed but less common.
          const thin = Math.max(w, h) / Math.min(w, h) > 4 ? 0.35 : 1;
          choices.push({ rect: { row, col, width: w, height: h }, weight: thin / (1 + distance) });
        }
      }

      if (choices.length === 0) {
        return null;
      }

      const total = choices.reduce((sum, choice) => sum + choice.weight, 0);
      let pick = rng() * total;
      let chosen = choices[choices.length - 1]!.rect;
      for (const choice of choices) {
        pick -= choice.weight;
        if (pick <= 0) {
          chosen = choice.rect;
          break;
        }
      }

      for (let r = chosen.row; r < chosen.row + chosen.height; r += 1) {
        for (let c = chosen.col; c < chosen.col + chosen.width; c += 1) {
          taken[r * width + c] = 1;
        }
      }
      rects.push(chosen);
    }
  }

  return rects;
}

export function placeClues(rects: readonly GenRect[], rng: Rng): GenClue[] {
  return rects.map((rect) => ({
    row: rect.row + Math.floor(rng() * rect.height),
    col: rect.col + Math.floor(rng() * rect.width),
    value: rect.width * rect.height,
  }));
}

// ---------------------------------------------------------------------------
// Logic solver
// ---------------------------------------------------------------------------

interface Candidate {
  readonly rect: GenRect;
  readonly cells: readonly number[];
}

interface SolveState {
  /** Remaining candidate indexes per clue. */
  readonly options: number[][];
  readonly fixed: boolean[];
}

interface Counters {
  singles: number;
  overlaps: number;
  hiddenCells: number;
  trials: number;
  rounds: number;
}

/** Every rectangle that holds this clue, has its area, and holds no other clue. */
export function candidateRects(
  width: number,
  height: number,
  clues: readonly GenClue[],
  clueIndex: number,
): GenRect[] {
  const clue = clues[clueIndex]!;
  const result: GenRect[] = [];
  for (let w = 1; w <= clue.value; w += 1) {
    if (clue.value % w !== 0) {
      continue;
    }
    const h = clue.value / w;
    if (w > width || h > height) {
      continue;
    }
    for (let row = clue.row - h + 1; row <= clue.row; row += 1) {
      for (let col = clue.col - w + 1; col <= clue.col; col += 1) {
        if (row < 0 || col < 0 || row + h > height || col + w > width) {
          continue;
        }
        let ok = true;
        for (let other = 0; other < clues.length && ok; other += 1) {
          if (other === clueIndex) {
            continue;
          }
          const o = clues[other]!;
          if (o.row >= row && o.row < row + h && o.col >= col && o.col < col + w) {
            ok = false;
          }
        }
        if (ok) {
          result.push({ row, col, width: w, height: h });
        }
      }
    }
  }
  return result;
}

function cellsOf(rect: GenRect, width: number): number[] {
  const cells: number[] = [];
  for (let r = rect.row; r < rect.row + rect.height; r += 1) {
    for (let c = rect.col; c < rect.col + rect.width; c += 1) {
      cells.push(r * width + c);
    }
  }
  return cells;
}

class LogicSolver {
  private readonly cellCount: number;
  readonly candidates: Candidate[][];

  constructor(puzzle: { width: number; height: number; clues: readonly GenClue[] }) {
    this.cellCount = puzzle.width * puzzle.height;
    this.candidates = puzzle.clues.map((_, index) =>
      candidateRects(puzzle.width, puzzle.height, puzzle.clues, index).map((rect) => ({
        rect,
        cells: cellsOf(rect, puzzle.width),
      })),
    );
  }

  initialState(): SolveState {
    return {
      options: this.candidates.map((list) => list.map((_, index) => index)),
      fixed: this.candidates.map(() => false),
    };
  }

  private clone(state: SolveState): SolveState {
    return { options: state.options.map((list) => [...list]), fixed: [...state.fixed] };
  }

  /** Removes from other clues every option touching `cells`. False on contradiction. */
  private exclude(state: SolveState, owner: number, cells: ReadonlySet<number>): boolean | 'changed' {
    let changed = false;
    for (let clue = 0; clue < state.options.length; clue += 1) {
      if (clue === owner) {
        continue;
      }
      const before = state.options[clue]!;
      const after = before.filter((option) =>
        this.candidates[clue]![option]!.cells.every((cell) => !cells.has(cell)),
      );
      if (after.length !== before.length) {
        state.options[clue] = after;
        changed = true;
        if (after.length === 0) {
          return false;
        }
      }
    }
    return changed ? 'changed' : true;
  }

  /**
   * Applies the simple rules until nothing changes. Returns false on a
   * contradiction. Counters are updated only when given.
   */
  propagate(state: SolveState, counters: Counters | null): boolean {
    for (;;) {
      if (counters !== null) {
        counters.rounds += 1;
      }
      let progressed = false;

      // Rule 1: only one rectangle left for a clue.
      for (let clue = 0; clue < state.options.length; clue += 1) {
        const list = state.options[clue]!;
        if (list.length === 0) {
          return false;
        }
        if (list.length === 1 && !state.fixed[clue]) {
          state.fixed[clue] = true;
          const cells = new Set(this.candidates[clue]![list[0]!]!.cells);
          if (this.exclude(state, clue, cells) === false) {
            return false;
          }
          if (counters !== null) {
            counters.singles += 1;
          }
          progressed = true;
        }
      }
      if (progressed) {
        continue;
      }

      // Rule 2: cells that every remaining rectangle of a clue covers.
      for (let clue = 0; clue < state.options.length; clue += 1) {
        if (state.fixed[clue]) {
          continue;
        }
        const list = state.options[clue]!;
        const counts = new Map<number, number>();
        for (const option of list) {
          for (const cell of this.candidates[clue]![option]!.cells) {
            counts.set(cell, (counts.get(cell) ?? 0) + 1);
          }
        }
        const shared = new Set<number>();
        for (const [cell, count] of counts) {
          if (count === list.length) {
            shared.add(cell);
          }
        }
        const outcome = this.exclude(state, clue, shared);
        if (outcome === false) {
          return false;
        }
        if (outcome === 'changed') {
          if (counters !== null) {
            counters.overlaps += 1;
          }
          progressed = true;
          break;
        }
      }
      if (progressed) {
        continue;
      }

      // Rule 3: a cell only one clue can still reach.
      const reachers: number[][] = Array.from({ length: this.cellCount }, () => []);
      for (let clue = 0; clue < state.options.length; clue += 1) {
        for (const option of state.options[clue]!) {
          for (const cell of this.candidates[clue]![option]!.cells) {
            const list = reachers[cell]!;
            if (list[list.length - 1] !== clue) {
              list.push(clue);
            }
          }
        }
      }
      for (let cell = 0; cell < this.cellCount; cell += 1) {
        const list = reachers[cell]!;
        if (list.length === 0) {
          return false;
        }
        if (list.length === 1) {
          const clue = list[0]!;
          const before = state.options[clue]!;
          const after = before.filter((option) =>
            this.candidates[clue]![option]!.cells.includes(cell),
          );
          if (after.length !== before.length) {
            state.options[clue] = after;
            if (counters !== null) {
              counters.hiddenCells += 1;
            }
            progressed = true;
            break;
          }
        }
      }
      if (!progressed) {
        return true;
      }
    }
  }

  isSolved(state: SolveState): boolean {
    return state.options.every((list) => list.length === 1);
  }

  /** One trial elimination: try a rectangle, propagate, drop it on contradiction. */
  trialStep(state: SolveState): boolean {
    const order = state.options
      .map((list, clue) => ({ clue, size: list.length }))
      .filter((entry) => entry.size > 1)
      .sort((a, b) => a.size - b.size || a.clue - b.clue);
    for (const { clue } of order) {
      for (const option of state.options[clue]!) {
        const trial = this.clone(state);
        trial.options[clue] = [option];
        if (!this.propagate(trial, null)) {
          state.options[clue] = state.options[clue]!.filter((entry) => entry !== option);
          return true;
        }
      }
    }
    return false;
  }
}

export function solveWithLogic(puzzle: {
  width: number;
  height: number;
  clues: readonly GenClue[];
}): LogicResult {
  const solver = new LogicSolver(puzzle);
  const counters: Counters = { singles: 0, overlaps: 0, hiddenCells: 0, trials: 0, rounds: 0 };
  const state = solver.initialState();
  const initialChoices = solver.candidates.reduce((sum, list) => sum + list.length, 0);

  let solved = false;
  for (;;) {
    if (!solver.propagate(state, counters)) {
      break;
    }
    if (solver.isSolved(state)) {
      solved = true;
      break;
    }
    if (!solver.trialStep(state)) {
      break;
    }
    counters.trials += 1;
  }

  const rects = solved
    ? state.options.map((list, clue) => solver.candidates[clue]![list[0]!]!.rect)
    : [];

  return {
    solved,
    rects,
    stats: {
      ...counters,
      meanInitialChoices: puzzle.clues.length === 0 ? 0 : initialChoices / puzzle.clues.length,
    },
  };
}

/**
 * Difficulty score. Bigger boards, more choices per clue and harder rules
 * (hidden cells, trials) all raise it.
 */
export function difficultyScore(puzzle: GenPuzzle, stats: LogicStats): number {
  const cells = puzzle.width * puzzle.height;
  return (
    cells * 0.12 +
    stats.meanInitialChoices * 2 +
    stats.overlaps * 0.6 +
    stats.hiddenCells * 1.2 +
    stats.trials * 6 +
    stats.rounds * 0.15
  );
}

export interface GeneratedPuzzle extends GenPuzzle {
  readonly score: number;
  readonly stats: LogicStats;
}

/** One attempt; null when the board is not fair (needs guessing) or partition failed. */
export function tryGenerate(
  size: number,
  rng: Rng,
  options: PartitionOptions,
): GeneratedPuzzle | null {
  const rects = randomPartition(size, size, rng, options);
  if (rects === null) {
    return null;
  }
  const clues = placeClues(rects, rng);
  const result = solveWithLogic({ width: size, height: size, clues });
  if (!result.solved) {
    return null;
  }
  const puzzle: GenPuzzle = { width: size, height: size, clues, solution: rects };
  return { ...puzzle, stats: result.stats, score: difficultyScore(puzzle, result.stats) };
}

export function puzzleKey(puzzle: GenPuzzle): string {
  return puzzle.clues.map((clue) => `${clue.row},${clue.col},${clue.value}`).join(';');
}
