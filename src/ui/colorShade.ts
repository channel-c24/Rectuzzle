function mixChannel(hex: string, offset: number, toward: number, amount: number): string {
  const raw = parseInt(hex.slice(offset, offset + 2), 16);
  const next = Math.max(0, Math.min(255, Math.round(raw + (toward - raw) * amount)));
  return next.toString(16).padStart(2, '0');
}

function mix(hex: string, toward: number, amount: number): string {
  const value = hex.replace('#', '');
  return `#${mixChannel(value, 0, toward, amount)}${mixChannel(value, 2, toward, amount)}${mixChannel(value, 4, toward, amount)}`.toUpperCase();
}

/** Darkens a #RRGGBB color toward black by `amount` (0..1). */
export function shadeHex(hex: string, amount: number): string {
  return mix(hex, 0, amount);
}

/** Lightens a #RRGGBB color toward white by `amount` (0..1). */
export function tintHex(hex: string, amount: number): string {
  return mix(hex, 255, amount);
}

/** Lower "thickness" edge of a tile, like the logo pieces. */
export function tileEdgeColor(hex: string): string {
  return shadeHex(hex, 0.3);
}

/** Thin light line along the top of a tile. */
export function tileHighlightColor(hex: string): string {
  return tintHex(hex, 0.4);
}

function relativeLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const linear = (offset: number) => {
    const channel = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4);
}

export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const MIN_INK_CONTRAST = 4.5;

/**
 * Clue numerals printed on a tile: a deep shade of the tile's own color,
 * darkened just enough to stay readable (WCAG 4.5:1) on that tile.
 */
export function tileInkColor(hex: string): string {
  const cached = inkCache.get(hex);
  if (cached !== undefined) {
    return cached;
  }
  let ink = shadeHex(hex, 0.95);
  for (let amount = 0.7; amount < 0.95; amount += 0.02) {
    const candidate = shadeHex(hex, amount);
    if (contrastRatio(candidate, hex) >= MIN_INK_CONTRAST) {
      ink = candidate;
      break;
    }
  }
  inkCache.set(hex, ink);
  return ink;
}

const inkCache = new Map<string, string>();
