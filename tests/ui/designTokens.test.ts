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
      background: '#141024',
      backgroundTop: '#1B1533',
      surface: '#241E3B',
      surfaceRaised: '#2E2749',
      surfaceSunken: '#1A1530',
      borderSubtle: '#3A3157',
      borderStrong: '#4B4070',
      text: '#F4F1FA',
      textSecondary: '#B9B2CE',
      textTertiary: '#8C84A6',
      textOnAccent: '#1A1024',
      primary: '#FFB26B',
      primaryPressed: '#F09A52',
      success: '#58DFA6',
      error: '#F2707E',
      warning: '#F2C94C',
      info: '#8FB8FF',
      boardFrame: '#2B2347',
      boardBackground: '#0E0A1C',
      emptyCell: '#1E1836',
      clueCell: '#4A3D6E',
      cellBorder: '#3B3159',
      clueTextOnCell: '#FFF7E8',
      clueTextOnFill: '#1A1024',
      previewBorder: '#FFE3A3',
      previewFill: 'rgba(255, 209, 102, 0.20)',
      successFill: 'rgba(88, 223, 166, 0.16)',
      errorFill: 'rgba(242, 112, 126, 0.16)',
      modalBackdrop: 'rgba(11, 8, 20, 0.78)',
    });
  });

  it('exposes the approved Twilight rectangle palette', () => {
    expect(twilightRectPalette).toEqual([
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
      md: 12,
      lg: 16,
      xl: 20,
      pill: 999,
    });
  });

  it('exposes the approved typography roles', () => {
    expect(Object.keys(typography).sort()).toEqual(
      ['body', 'button', 'caption', 'display', 'heading', 'hero', 'label', 'stat', 'title'].sort(),
    );

    expect(typography.display).toMatchObject({
      fontSize: 30,
      lineHeight: 36,
      fontWeight: '800',
    });
    expect(typography.title).toMatchObject({
      fontSize: 26,
      lineHeight: 32,
      fontWeight: '800',
    });
    expect(typography.heading).toMatchObject({
      fontSize: 20,
      lineHeight: 26,
      fontWeight: '800',
    });
    expect(typography.body).toMatchObject({
      fontSize: 15,
      lineHeight: 22,
      fontWeight: '400',
    });
    expect(typography.label).toMatchObject({
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '700',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    });
    expect(typography.caption).toMatchObject({
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
    });
    expect(typography.button).toMatchObject({
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
    });
    expect(typography.stat).toMatchObject({
      fontSize: 24,
      lineHeight: 28,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    });
    expect(typography.hero).toMatchObject({
      fontSize: 44,
      lineHeight: 48,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    });
  });

  it('exposes iOS and Android compatible shadow presets', () => {
    expect(shadows.card).toEqual({
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.24,
      shadowRadius: 12,
      elevation: 4,
    });
    expect(shadows.modal).toEqual({
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.32,
      shadowRadius: 24,
      elevation: 10,
    });
    expect(shadows.board).toEqual({
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.28,
      shadowRadius: 16,
      elevation: 6,
    });
  });
});
