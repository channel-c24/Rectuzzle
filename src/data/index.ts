import { RAW_PUZZLES } from './puzzles';
import { PuzzleDefinitionError, parsePuzzleCatalog } from './schema';
import type { Puzzle, PuzzleCatalog } from '../domain/types';

export const PUZZLES: PuzzleCatalog = parsePuzzleCatalog(RAW_PUZZLES);

function firstPuzzle(catalog: PuzzleCatalog): Puzzle {
  const first = catalog[0];
  if (first === undefined) {
    throw new PuzzleDefinitionError('Catalog must contain at least one puzzle.');
  }
  return first;
}

export const DEFAULT_PUZZLE: Puzzle = firstPuzzle(PUZZLES);

export function getPuzzleById(id: string): Puzzle | undefined {
  return PUZZLES.find((puzzle) => puzzle.id === id);
}
