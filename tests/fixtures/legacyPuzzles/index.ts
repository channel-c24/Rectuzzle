// The 30 hand-made puzzles that shipped before the generated catalog.
// Kept only as stable test fixtures; the app no longer bundles them.
import { parsePuzzleCatalog } from '../../../src/data/schema';
import type { Puzzle, PuzzleCatalog } from '../../../src/domain/types';

import raw4x4_001 from './4x4-001.json';
import raw4x4_002 from './4x4-002.json';
import raw4x4_003 from './4x4-003.json';
import raw4x4_004 from './4x4-004.json';
import raw5x5_005 from './5x5-005.json';
import raw5x5_006 from './5x5-006.json';
import raw5x5_007 from './5x5-007.json';
import raw5x5_008 from './5x5-008.json';
import raw5x5_009 from './5x5-009.json';
import raw5x5_010 from './5x5-010.json';
import raw6x6_011 from './6x6-011.json';
import raw6x6_012 from './6x6-012.json';
import raw6x6_013 from './6x6-013.json';
import raw6x6_014 from './6x6-014.json';
import raw6x6_015 from './6x6-015.json';
import raw6x6_016 from './6x6-016.json';
import raw6x6_017 from './6x6-017.json';
import raw6x6_018 from './6x6-018.json';
import raw6x6_019 from './6x6-019.json';
import raw6x6_020 from './6x6-020.json';
import raw7x7_021 from './7x7-021.json';
import raw7x7_022 from './7x7-022.json';
import raw7x7_023 from './7x7-023.json';
import raw7x7_024 from './7x7-024.json';
import raw7x7_025 from './7x7-025.json';
import raw7x7_026 from './7x7-026.json';
import raw7x7_027 from './7x7-027.json';
import raw7x7_028 from './7x7-028.json';
import raw7x7_029 from './7x7-029.json';
import raw7x7_030 from './7x7-030.json';

export const LEGACY_RAW_PUZZLES: readonly unknown[] = [
  raw4x4_001,
  raw4x4_002,
  raw4x4_003,
  raw4x4_004,
  raw5x5_005,
  raw5x5_006,
  raw5x5_007,
  raw5x5_008,
  raw5x5_009,
  raw5x5_010,
  raw6x6_011,
  raw6x6_012,
  raw6x6_013,
  raw6x6_014,
  raw6x6_015,
  raw6x6_016,
  raw6x6_017,
  raw6x6_018,
  raw6x6_019,
  raw6x6_020,
  raw7x7_021,
  raw7x7_022,
  raw7x7_023,
  raw7x7_024,
  raw7x7_025,
  raw7x7_026,
  raw7x7_027,
  raw7x7_028,
  raw7x7_029,
  raw7x7_030,
];

export const LEGACY_PUZZLES: PuzzleCatalog = parsePuzzleCatalog(LEGACY_RAW_PUZZLES);

export function getLegacyPuzzleById(id: string): Puzzle | undefined {
  return LEGACY_PUZZLES.find((puzzle) => puzzle.id === id);
}

export function legacyPuzzle(id: string): Puzzle {
  const puzzle = getLegacyPuzzleById(id);
  if (puzzle === undefined) {
    throw new Error(`Missing legacy fixture ${id}.`);
  }
  return puzzle;
}
