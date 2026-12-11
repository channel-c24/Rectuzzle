// Single source of truth for the live rectangle colors, shared by the UI layer
// and the game state (which needs the palette size to resolve adjacency
// conflicts). The values mirror the approved Twilight rectangle palette.
export const rectPalette = [
  '#5BC0FF',
  '#A78BFA',
  '#FF9E5E',
  '#58DFA6',
  '#F7A6D8',
  '#F2C94C',
  '#4C8DFF',
  '#F2707E',
  '#3FD6C4',
  '#C4E76A',
  '#E57BFF',
  '#D9C7AE',
];

export const PALETTE_SIZE = rectPalette.length;
