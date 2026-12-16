// Single source of truth for the live rectangle colors, shared by the UI layer
// and the game state (which needs the palette size to resolve adjacency
// conflicts). The values mirror the approved Twilight rectangle palette (premium
// jewel-tone refresh, same twelve slots and order).
export const rectPalette = [
  '#4AA8F0',
  '#9B7BF0',
  '#F59152',
  '#43C998',
  '#EE8FC6',
  '#EDBE3E',
  '#3F7BEA',
  '#E8606F',
  '#2FC0AE',
  '#AED65A',
  '#D46CF0',
  '#CDB894',
];

export const PALETTE_SIZE = rectPalette.length;
