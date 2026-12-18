import {
  colors,
  radii,
  rectPalette,
  shadows,
  spacing,
  twilightColors,
  twilightRectPalette,
  typography,
} from '../../src/ui/theme';
import { tileInkColor } from '../../src/ui/colorShade';

const NORMAL_TEXT_MINIMUM = 4.5;
const LARGE_TEXT_MINIMUM = 3;

function parseHexColor(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (match === null) {
    throw new Error(`Expected a six-digit hex color, received ${hex}`);
  }

  const value = match[1]!;
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function linearizeChannel(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.04045
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const [red, green, blue] = parseHexColor(hex);
  return (
    0.2126 * linearizeChannel(red) +
    0.7152 * linearizeChannel(green) +
    0.0722 * linearizeChannel(blue)
  );
}

function contrastRatio(foreground: string, background: string): number {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function expectNormalTextContrast(foreground: string, background: string): void {
  expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(NORMAL_TEXT_MINIMUM);
}

describe('WCAG contrast helper', () => {
  it('returns 21:1 for black on white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });

  it('returns 1:1 for identical colors', () => {
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5);
  });

  it('is symmetric', () => {
    const forward = contrastRatio(twilightColors.text, twilightColors.background);
    const reverse = contrastRatio(twilightColors.background, twilightColors.text);
    expect(forward).toBeCloseTo(reverse, 10);
  });
});

describe('Twilight token contract', () => {
  it('exposes the approved core, semantic, board, and overlay tokens', () => {
    expect(twilightColors).toEqual({
      background: '#0F151F',
      backgroundTop: '#192233',
      surface: '#192130',
      surfaceRaised: '#222D40',
      surfaceSunken: '#131A26',
      surfaceHighlight: 'rgba(255, 255, 255, 0.07)',
      surfaceEdge: 'rgba(0, 0, 0, 0.32)',
      borderSubtle: '#273245',
      borderStrong: '#3B4C6A',
      text: '#F5F1FA',
      textSecondary: '#B2BBCB',
      textTertiary: '#8B96A9',
      textOnAccent: '#1A1024',
      primary: '#FFB26B',
      primaryPressed: '#F09A52',
      primaryEdge: '#C9773A',
      primaryHighlight: '#FFE2C4',
      success: '#43C998',
      error: '#F2707E',
      warning: '#F2C94C',
      info: '#8FB8FF',
      gold: '#F5BE3D',
      goldEdge: '#9A6510',
      starEmpty: 'rgba(255, 255, 255, 0.16)',
      boardFrame: '#273245',
      boardBackground: '#090E17',
      emptyCell: '#172030',
      wellShade: '#0B111B',
      clueCell: '#33445F',
      clueRing: '#4D648B',
      cellBorder: '#273245',
      clueTextOnCell: '#FFF7E8',
      clueTextOnFill: '#1A1024',
      previewBorder: '#FFB26B',
      previewFill: 'rgba(255, 178, 107, 0.24)',
      successFill: 'rgba(67, 201, 152, 0.16)',
      errorFill: 'rgba(242, 112, 126, 0.16)',
      modalBackdrop: 'rgba(5, 8, 16, 0.72)',
      shadow: '#000000',
    });
  });

  it('exposes the approved Twilight rectangle palette', () => {
    expect(twilightRectPalette).toEqual([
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
    ]);
  });
});

describe('Twilight text contrast', () => {
  it('renders primary text on the background', () => {
    expectNormalTextContrast(twilightColors.text, twilightColors.background);
  });

  it('renders secondary text on the background', () => {
    expectNormalTextContrast(twilightColors.textSecondary, twilightColors.background);
  });

  it('renders tertiary text on the background', () => {
    expectNormalTextContrast(twilightColors.textTertiary, twilightColors.background);
  });

  it('renders primary and secondary text on surfaces', () => {
    expectNormalTextContrast(twilightColors.text, twilightColors.surface);
    expectNormalTextContrast(twilightColors.textSecondary, twilightColors.surface);
  });

  it('renders dark text on the primary accent', () => {
    expectNormalTextContrast(twilightColors.textOnAccent, twilightColors.primary);
  });

  it('renders dark text on the success accent', () => {
    expectNormalTextContrast(twilightColors.textOnAccent, twilightColors.success);
  });

  it('renders dark text on the warning accent', () => {
    expectNormalTextContrast(twilightColors.textOnAccent, twilightColors.warning);
  });

  it('renders semantic text colors on the background', () => {
    expectNormalTextContrast(twilightColors.primary, twilightColors.background);
    expectNormalTextContrast(twilightColors.success, twilightColors.background);
    expectNormalTextContrast(twilightColors.error, twilightColors.background);
    expectNormalTextContrast(twilightColors.info, twilightColors.background);
  });
});

describe('Twilight HUD surface contrast', () => {
  it('keeps HUD text and semantic tones readable on the sunken surface', () => {
    for (const color of [
      twilightColors.text,
      twilightColors.textSecondary,
      twilightColors.textTertiary,
      twilightColors.primary,
      twilightColors.success,
      twilightColors.error,
    ]) {
      expectNormalTextContrast(color, twilightColors.surfaceSunken);
    }
  });
});

describe('Twilight large-text contrast', () => {
  it('keeps the hero accent readable on cards', () => {
    expect(contrastRatio(twilightColors.primary, twilightColors.surface)).toBeGreaterThanOrEqual(
      LARGE_TEXT_MINIMUM,
    );
  });

  it('keeps the warning time value readable on the background', () => {
    expect(contrastRatio(twilightColors.error, twilightColors.background)).toBeGreaterThanOrEqual(
      LARGE_TEXT_MINIMUM,
    );
  });
});

describe('Twilight clue contrast', () => {
  it('renders clue numerals on clue cells', () => {
    expectNormalTextContrast(twilightColors.clueTextOnCell, twilightColors.clueCell);
  });

  for (const color of twilightRectPalette) {
    it(`renders clue numerals on the placed rectangle ${color}`, () => {
      expectNormalTextContrast(twilightColors.clueTextOnFill, color);
    });
  }
});

describe('tile clue ink contrast', () => {
  for (const color of rectPalette) {
    it(`prints readable clue numerals in a deep shade of ${color}`, () => {
      expectNormalTextContrast(tileInkColor(color), color);
    });
  }
});

describe('live board palette contrast', () => {
  it('keeps every live rectangle color readable behind clue numerals', () => {
    for (const color of rectPalette) {
      expectNormalTextContrast(twilightColors.clueTextOnFill, color);
    }
  });

  it('keeps every live rectangle color distinct from the board surfaces', () => {
    for (const color of rectPalette) {
      expect(contrastRatio(color, twilightColors.boardBackground)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(color, twilightColors.emptyCell)).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the removal fill readable behind clue numerals', () => {
    expectNormalTextContrast(twilightColors.clueTextOnFill, twilightColors.error);
  });
});

describe('legacy color compatibility', () => {
  it('keeps every existing color token unchanged', () => {
    expect(colors).toEqual({
      background: '#0f172a',
      boardBackground: '#020617',
      clueCell: '#334155',
      emptyCell: '#0b1220',
      cellBorder: '#1e293b',
      pending: '#fbbf24',
      text: '#e2e8f0',
      subtitle: '#94a3b8',
      error: '#f87171',
      success: '#4ade80',
      info: '#94a3b8',
      button: '#1e293b',
      buttonDisabled: '#131c2e',
      buttonText: '#e2e8f0',
    });
  });

  it('moves the approved Twilight palette into the live palette', () => {
    expect(rectPalette).toEqual(twilightRectPalette);
  });

  it('keeps the new tokens in a separate namespace', () => {
    expect(twilightColors.background).not.toBe(colors.background);
    expect(twilightColors.boardBackground).not.toBe(colors.boardBackground);
    expect(twilightColors.clueCell).not.toBe(colors.clueCell);
    expect(twilightColors.emptyCell).not.toBe(colors.emptyCell);
    expect(twilightColors.cellBorder).not.toBe(colors.cellBorder);
    expect(twilightColors.text).not.toBe(colors.text);
    expect(twilightColors.success).not.toBe(colors.success);
    expect(twilightColors.error).not.toBe(colors.error);
    expect(twilightColors.info).not.toBe(colors.info);
  });

  it('exposes twelve unique Twilight rectangle colors', () => {
    expect(twilightRectPalette).toHaveLength(12);
    expect(new Set(twilightRectPalette).size).toBe(twilightRectPalette.length);
  });
});

describe('design scales', () => {
  it('exposes the approved spacing scale', () => {
    expect(spacing).toEqual({
      xs: 4,
      sm: 8,
      md: 12,
      lg: 16,
      xl: 20,
      xxl: 24,
      xxxl: 32,
    });
  });

  it('exposes the approved radius scale', () => {
    expect(radii).toEqual({
      sm: 8,
      md: 14,
      lg: 18,
      xl: 22,
      sheet: 30,
      pill: 999,
    });
  });

  it('exposes the approved typography roles', () => {
    expect(Object.keys(typography).sort()).toEqual(
      [
        'body',
        'bodyStrong',
        'button',
        'caption',
        'display',
        'heading',
        'hero',
        'label',
        'stat',
        'title',
      ].sort(),
    );

    expect(typography.display).toMatchObject({ fontSize: 30, lineHeight: 38, fontFamily: 'Nunito-ExtraBold' });
    expect(typography.title).toMatchObject({ fontSize: 27, lineHeight: 34, fontFamily: 'Nunito-ExtraBold' });
    expect(typography.heading).toMatchObject({ fontSize: 20, lineHeight: 26, fontFamily: 'Nunito-ExtraBold' });
    expect(typography.body).toMatchObject({ fontSize: 16, lineHeight: 23, fontFamily: 'Figtree-Regular' });
    expect(typography.bodyStrong).toMatchObject({ fontSize: 16, lineHeight: 23, fontFamily: 'Figtree-SemiBold' });
    expect(typography.label).toMatchObject({ fontSize: 13, lineHeight: 17, fontFamily: 'Figtree-SemiBold' });
    expect(typography.caption).toMatchObject({ fontSize: 13, lineHeight: 17, fontFamily: 'Figtree-Medium' });
    expect(typography.button).toMatchObject({ fontSize: 17, lineHeight: 22, fontFamily: 'Nunito-ExtraBold' });
    expect(typography.stat).toMatchObject({
      fontSize: 22,
      lineHeight: 28,
      fontFamily: 'Fredoka-SemiBold',
      fontVariant: ['tabular-nums'],
    });
    expect(typography.hero).toMatchObject({
      fontSize: 44,
      lineHeight: 52,
      fontFamily: 'Fredoka-SemiBold',
      fontVariant: ['tabular-nums'],
    });
  });

  it('never sets a font weight, since each weight is its own font family', () => {
    for (const role of Object.values(typography)) {
      expect(role).not.toHaveProperty('fontWeight');
    }
  });

  it('exposes iOS and Android compatible shadow presets', () => {
    expect(shadows.card).toEqual({
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.28,
      shadowRadius: 18,
      elevation: 5,
    });
    expect(shadows.modal).toEqual({
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: -12 },
      shadowOpacity: 0.4,
      shadowRadius: 28,
      elevation: 12,
    });
    expect(shadows.board).toEqual({
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.4,
      shadowRadius: 22,
      elevation: 8,
    });
  });
});
