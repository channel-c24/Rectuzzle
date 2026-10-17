export interface Coord {
  readonly row: number;
  readonly col: number;
}

export interface Rect {
  readonly row: number;
  readonly col: number;
  readonly width: number;
  readonly height: number;
}

export interface Clue {
  readonly row: number;
  readonly col: number;
  readonly value: number;
}

export interface Puzzle {
  readonly version: number;
  readonly id: string;
  readonly size: number;
  readonly clues: readonly Clue[];
  readonly solution?: readonly Rect[];
}
