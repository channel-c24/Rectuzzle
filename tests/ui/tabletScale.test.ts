import { MAX_TABLET_SCALE, scaled, tabletScaleFor, uiScale } from '../../src/ui/tabletScale';

describe('tabletScaleFor', () => {
  it('keeps phones at their designed size', () => {
    expect(tabletScaleFor(430, 932, false)).toBe(1);
    expect(tabletScaleFor(750, 1334, false)).toBe(1);
  });

  it('enlarges tablets by their shortest side', () => {
    expect(tabletScaleFor(600, 960, true)).toBeCloseTo(600 / 430);
  });

  it('caps the scale on large tablets', () => {
    expect(tabletScaleFor(1032, 1376, true)).toBe(MAX_TABLET_SCALE);
    expect(tabletScaleFor(1376, 1032, true)).toBe(MAX_TABLET_SCALE);
  });

  it('never shrinks a small tablet window', () => {
    expect(tabletScaleFor(320, 480, true)).toBe(1);
  });

  it('falls back to 1 for unusable sizes', () => {
    expect(tabletScaleFor(Number.NaN, 900, true)).toBe(1);
  });
});

describe('scaled', () => {
  it('is the identity in the phone test environment', () => {
    expect(uiScale).toBe(1);
    expect(scaled(460)).toBe(460);
  });
});
