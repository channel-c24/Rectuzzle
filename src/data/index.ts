import raw4x4 from './puzzles/4x4-001.json';
import { parsePuzzle } from './schema';
import type { Puzzle } from '../domain/types';

export const DEFAULT_PUZZLE: Puzzle = parsePuzzle(raw4x4 as unknown);

export const PUZZLES: readonly Puzzle[] = [DEFAULT_PUZZLE];
