let mockReduceMotion = false;

jest.mock('../../src/ui/useReducedMotion', () => ({
  useReducedMotion: () => mockReduceMotion,
}));

import * as React from 'react';

import type { ScoreBreakdown } from '../../src/state/endlessScore';
import {
  PuzzleCompletePopup,
  displayPuzzleScore,
  formatRemovalPenalty,
  formatSignedPoints,
  isRemovalPenaltyCapped,
} from '../../src/ui/PuzzleCompletePopup';
import { radii, shadows, spacing, twilightColors, typography } from '../../src/ui/theme';
import {
  findByTestID,
  findNode,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
  type RendererNode,
} from '../support/testRenderer';

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

const ZERO_REMOVALS: ScoreBreakdown = {
  basePoints: 600,
  speedBonus: 300,
  removalCount: 0,
  removalPenalty: 0,
  total: 900,
};

type PopupProps = React.ComponentProps<typeof PuzzleCompletePopup>;

function renderPopup(overrides: Partial<PopupProps> = {}): string {
  return renderToStaticMarkup(
    React.createElement(PuzzleCompletePopup, {
      puzzleNumber: 4,
      scoreBreakdown: ZERO_REMOVALS,
      runScore: 1_800,
      completedCount: 2,
      personalBest: { bestScore: 250 },
      loadStatus: 'ready',
      onNext: () => undefined,
      onHome: () => undefined,
      ...overrides,
    }),
  );
}

describe('PuzzleCompletePopup structure', () => {
  it('renders through a React Native Modal so the underlying board and Quit button are blocked', () => {
    const html = renderPopup();

    expect(html).toMatch(/^<Modal[\s>]/);
    expect(html).toContain('Puzzle 4 Complete!');
    expect(html).toContain('Next');
    expect(html).toContain('Home');
    expect(html).toContain('Puzzles Solved');
    expect(html).toContain('Personal Best');
  });

  it('shows every component of the score breakdown and the cumulative run score', () => {
    const html = renderPopup();

    expect(html).toContain('Base points');
    expect(html).toContain('+600');
    expect(html).toContain('Speed bonus');
    expect(html).toContain('+300');
    expect(html).toContain('Removals');
    expect(html).toContain('Removal penalty');
    expect(html).toContain('Puzzle Score');
    expect(html).toContain('Total Run Score');
    expect(html).toContain('>900<');
    expect(html).toContain('>1800<');
  });
});

describe('zero-removal state', () => {
  it('shows a neutral zero removal and penalty without cap warning styling', () => {
    const html = renderPopup();

    expect(html).toContain('>0<');
    expect(html).not.toContain('-0');
    expect(html).not.toContain('Maximum removal penalty applied');
    expect(isRemovalPenaltyCapped(ZERO_REMOVALS)).toBe(false);
  });
});

describe('removal penalty states', () => {
  it('shows one removal and its penalty', () => {
    const html = renderPopup({
      scoreBreakdown: {
        basePoints: 600,
        speedBonus: 300,
        removalCount: 1,
        removalPenalty: 100,
        total: 800,
      },
    });

    expect(html).toContain('>1<');
    expect(html).toContain('-100');
    expect(html).toContain('>800<');
    expect(html).not.toContain('Maximum removal penalty applied');
  });

  it('shows multiple removals and their accumulated penalty', () => {
    const html = renderPopup({
      puzzleNumber: 5,
      completedCount: 4,
      scoreBreakdown: {
        basePoints: 600,
        speedBonus: 300,
        removalCount: 3,
        removalPenalty: 300,
        total: 600,
      },
    });

    expect(html).toContain('>3<');
    expect(html).toContain('-300');
    expect(html).toContain('>600<');
  });

  it('flags when the removal penalty reaches the maximum available deduction', () => {
    const capped: ScoreBreakdown = {
      basePoints: 600,
      speedBonus: 300,
      removalCount: 9,
      removalPenalty: 900,
      total: 0,
    };

    const html = renderPopup({ scoreBreakdown: capped });

    expect(isRemovalPenaltyCapped(capped)).toBe(true);
    expect(html).toContain('Maximum removal penalty applied');
  });

  it('does not flag a penalty that only partially consumes the puzzle score', () => {
    const partial: ScoreBreakdown = {
      basePoints: 600,
      speedBonus: 300,
      removalCount: 2,
      removalPenalty: 200,
      total: 700,
    };

    expect(isRemovalPenaltyCapped(partial)).toBe(false);
    expect(renderPopup({ scoreBreakdown: partial })).not.toContain(
      'Maximum removal penalty applied',
    );
  });
});

describe('puzzle and run score display', () => {
  it('renders a zero puzzle score correctly', () => {
    const html = renderPopup({
      scoreBreakdown: {
        basePoints: 200,
        speedBonus: 100,
        removalCount: 3,
        removalPenalty: 300,
        total: 0,
      },
      runScore: 500,
    });

    expect(html).toContain('Puzzle Score');
    expect(html).toContain('>0<');
    expect(html).toContain('>500<');
  });

  it('shows the cumulative run score from the caller', () => {
    const html = renderPopup({ runScore: 2_400 });

    expect(html).toContain('Total Run Score');
    expect(html).toContain('>2400<');
  });

  it('never displays a negative puzzle or run score', () => {
    const malformed: ScoreBreakdown = {
      basePoints: 200,
      speedBonus: 100,
      removalCount: 4,
      removalPenalty: 300,
      total: -200,
    };

    expect(displayPuzzleScore(malformed)).toBe(0);

    const html = renderPopup({ scoreBreakdown: malformed, runScore: -50 });
    expect(html).not.toContain('>-200<');
    expect(html).not.toContain('>-50<');
  });
});

describe('score formatting helpers', () => {
  it('formats base and speed values as signed non-negative points', () => {
    expect(formatSignedPoints(600)).toBe('+600');
    expect(formatSignedPoints(0)).toBe('+0');
    expect(formatSignedPoints(-10)).toBe('+0');
  });

  it('formats the removal penalty as a negative value with a neutral zero', () => {
    expect(formatRemovalPenalty(0)).toBe('0');
    expect(formatRemovalPenalty(300)).toBe('-300');
    expect(formatRemovalPenalty(-5)).toBe('0');
  });
});

function renderPopupTree(overrides: Partial<PopupProps> = {}) {
  return renderTree(
    React.createElement(PuzzleCompletePopup, {
      puzzleNumber: 4,
      scoreBreakdown: ZERO_REMOVALS,
      runScore: 1_800,
      completedCount: 2,
      personalBest: { bestScore: 250 },
      loadStatus: 'ready',
      onNext: jest.fn(),
      onHome: jest.fn(),
      ...overrides,
    }),
  );
}

function modalNode(root: RendererNode): RendererNode {
  const node = findNode(root, (candidate) => candidate.props.animationType !== undefined);
  if (node === null) {
    throw new Error('Expected the React Native Modal to be rendered.');
  }
  return node;
}

function textNode(root: RendererNode, value: string): RendererNode {
  const node = findNode(
    root,
    (candidate) => candidate.type === 'Text' && textOf(candidate) === value,
  );
  if (node === null) {
    throw new Error(`Expected a text node with "${value}".`);
  }
  return node;
}

function roleButtons(root: RendererNode): RendererNode[] {
  return findNodes(root, (node) => node.props.accessibilityRole === 'button');
}

afterEach(() => {
  mockReduceMotion = false;
});

describe('PuzzleCompletePopup Twilight presentation', () => {
  it('uses the shared modal backdrop and Surface card treatment', async () => {
    const mounted = await renderPopupTree();

    try {
      expect(styleOf(findByTestID(mounted.container, 'puzzle-complete-backdrop')).backgroundColor).toBe(
        twilightColors.modalBackdrop,
      );

      // A bottom sheet: raised surface, rounded top corners only.
      const cardStyle = styleOf(findByTestID(mounted.container, 'puzzle-complete-card'));
      expect(cardStyle.backgroundColor).toBe(twilightColors.surfaceRaised);
      expect(cardStyle.borderColor).toBe(twilightColors.borderSubtle);
      expect(cardStyle.padding).toBe(spacing.xxl);
      expect(cardStyle.borderRadius).toBe(radii.sheet);
      expect(cardStyle.borderBottomLeftRadius).toBe(0);
      expect(cardStyle.borderBottomRightRadius).toBe(0);
      expect(cardStyle.width).toBe('100%');
      expect(cardStyle.shadowColor).toBe(twilightColors.shadow);
      expect(cardStyle.shadowOffset).toEqual(shadows.modal.shadowOffset);
      expect(cardStyle.shadowOpacity).toBe(shadows.modal.shadowOpacity);
      expect(cardStyle.shadowRadius).toBe(shadows.modal.shadowRadius);
      expect(cardStyle.elevation).toBe(shadows.modal.elevation);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the title and total score hierarchy while preserving the copy', async () => {
    const mounted = await renderPopupTree();

    try {
      const title = styleOf(textNode(mounted.container, 'Puzzle 4 Complete!'));
      expect(title.color).toBe(twilightColors.text);
      expect(title.fontSize).toBe(typography.title.fontSize);
      expect(title.fontFamily).toBe(typography.title.fontFamily);

      const total = styleOf(textNode(mounted.container, '900'));
      expect(total.color).toBe(twilightColors.text);
      expect(total.fontSize).toBe(typography.stat.fontSize);
      expect(total.lineHeight).toBe(typography.stat.lineHeight);
      expect(total.fontVariant).toEqual(['tabular-nums']);
    } finally {
      mounted.unmount();
    }
  });

  it('uses tabular numerals for the breakdown values and both stat values', async () => {
    const mounted = await renderPopupTree();

    try {
      for (const value of ['+600', '+300', '0', '900', '2', '250']) {
        const nodes = findNodes(
          mounted.container,
          (node) => node.type === 'Text' && textOf(node) === value,
        );
        expect(nodes.length).toBeGreaterThan(0);
        for (const node of nodes) {
          expect(styleOf(node).fontVariant).toEqual(['tabular-nums']);
        }
      }
    } finally {
      mounted.unmount();
    }
  });

  it('renders the run score in a sunken Surface panel', async () => {
    const mounted = await renderPopupTree();

    try {
      const panelStyle = styleOf(findByTestID(mounted.container, 'puzzle-complete-run-score'));
      expect(panelStyle.backgroundColor).toBe(twilightColors.surfaceSunken);
      expect(panelStyle.padding).toBe(spacing.md);
      expect(panelStyle.borderRadius).toBe(radii.md);

      expect(styleOf(textNode(mounted.container, 'Total Run Score')).color).toBe(
        twilightColors.textTertiary,
      );
      const runScore = styleOf(textNode(mounted.container, '1800'));
      expect(runScore.fontSize).toBe(typography.stat.fontSize);
      expect(runScore.color).toBe(twilightColors.primary);
      expect(runScore.fontVariant).toEqual(['tabular-nums']);
    } finally {
      mounted.unmount();
    }
  });

  it('orders Next before Home with the shared primary and secondary variants', async () => {
    const onNext = jest.fn();
    const onHome = jest.fn();
    const mounted = await renderPopupTree({ onNext, onHome });

    try {
      expect(roleButtons(mounted.container).map(textOf)).toEqual(['Next', 'Home']);

      const nextStyle = styleOf(findByTestID(mounted.container, 'puzzle-complete-next-button'));
      expect(nextStyle.backgroundColor).toBe(twilightColors.primary);
      expect(nextStyle.backgroundColor).not.toBe(twilightColors.success);
      expect(nextStyle.borderColor).toBe(twilightColors.primaryEdge);
      expect(nextStyle.minHeight).toBe(52);

      const homeStyle = styleOf(findByTestID(mounted.container, 'puzzle-complete-home-button'));
      expect(homeStyle.backgroundColor).toBe(twilightColors.surface);
      expect(homeStyle.borderColor).toBe(twilightColors.borderStrong);
      expect(homeStyle.minHeight).toBe(52);

      expect(styleOf(textNode(mounted.container, 'Next')).color).toBe(
        twilightColors.textOnAccent,
      );

      await press(findByTestID(mounted.container, 'puzzle-complete-next-button'));
      expect(onNext).toHaveBeenCalledTimes(1);
      expect(onHome).not.toHaveBeenCalled();

      await press(findByTestID(mounted.container, 'puzzle-complete-home-button'));
      expect(onHome).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });
});

describe('PuzzleCompletePopup Reduced Motion', () => {
  it('keeps the native fade when Reduced Motion is off', async () => {
    mockReduceMotion = false;
    const mounted = await renderPopupTree();

    try {
      expect(modalNode(mounted.container).props.animationType).toBe('fade');
    } finally {
      mounted.unmount();
    }
  });

  it('skips the native fade when Reduced Motion is on', async () => {
    mockReduceMotion = true;
    const mounted = await renderPopupTree();

    try {
      expect(modalNode(mounted.container).props.animationType).toBe('none');
      expect(findByTestID(mounted.container, 'puzzle-complete-card')).toBeDefined();
    } finally {
      mounted.unmount();
    }
  });
});
