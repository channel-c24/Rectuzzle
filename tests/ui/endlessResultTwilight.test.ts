let mockReduceMotion = false;

jest.mock('../../src/ui/useReducedMotion', () => ({
  useReducedMotion: () => mockReduceMotion,
}));

import * as React from 'react';

import { EndlessResultScreen } from '../../src/ui/EndlessResultScreen';
import { spacing, twilightColors, typography } from '../../src/ui/theme';
import {
  findByTestID,
  findNode,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
  textsIn,
  type RendererNode,
} from '../support/testRenderer';

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

type ResultProps = React.ComponentProps<typeof EndlessResultScreen>;

function renderResult(overrides: Partial<ResultProps> = {}) {
  return renderTree(
    React.createElement(EndlessResultScreen, {
      endReason: 'quit',
      score: 1_234,
      completedCount: 7,
      personalBest: { bestScore: 900 },
      loadStatus: 'ready',
      saveStatus: 'saved',
      isNewBest: false,
      onPlayAgain: jest.fn(),
      onExitToModes: jest.fn(),
      ...overrides,
    }),
  );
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

function elementChildren(node: RendererNode): RendererNode[] {
  return node.children.filter((child): child is RendererNode => typeof child !== 'string');
}

function parentOf(root: RendererNode, target: RendererNode): RendererNode | null {
  for (const child of elementChildren(root)) {
    if (child === target) {
      return root;
    }
    const found = parentOf(child, target);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

function findStatsRow(root: RendererNode): RendererNode {
  const row = findNode(
    root,
    (node) =>
      node.type === 'View' &&
      styleOf(node).flexDirection === 'row' &&
      styleOf(node).justifyContent === 'space-around',
  );
  if (row === null) {
    throw new Error('Expected the result statistics row.');
  }
  return row;
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

afterEach(() => {
  mockReduceMotion = false;
});

describe('EndlessResultScreen Twilight layout', () => {
  it('uses the Twilight screen background and keeps the result content', async () => {
    const mounted = await renderResult();

    try {
      expect(styleOf(findByTestID(mounted.container, 'endless-result-screen')).backgroundColor).toBe(
        twilightColors.background,
      );

      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining([
          'Run Ended',
          'Endless Series',
          'Final score',
          '1234',
          'Puzzles solved',
          '7',
          'Personal best',
          '900',
          'Play Again',
          'Modes',
        ]),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('places the Final Score hero above the two supporting statistics', async () => {
    const mounted = await renderResult();

    try {
      const texts = textsIn(mounted.container);
      const heroIndex = texts.indexOf('Final score');
      const solvedIndex = texts.indexOf('Puzzles solved');
      const bestIndex = texts.indexOf('Personal best');
      const actionsIndex = texts.indexOf('Play Again');

      expect(heroIndex).toBeGreaterThanOrEqual(0);
      expect(heroIndex).toBeLessThan(solvedIndex);
      expect(solvedIndex).toBeLessThan(bestIndex);
      expect(bestIndex).toBeLessThan(actionsIndex);

      // Only two supporting statistics follow the hero.
      const statLabels = texts.filter(
        (value) => value === 'Puzzles solved' || value === 'Personal best',
      );
      expect(statLabels).toEqual(['Puzzles solved', 'Personal best']);
    } finally {
      mounted.unmount();
    }
  });

  it('renders the score with the hero typography and tabular numerals', async () => {
    const mounted = await renderResult();

    try {
      const scoreNode = findByTestID(mounted.container, 'endless-result-score');
      const scoreStyle = styleOf(scoreNode);

      expect(textOf(scoreNode)).toBe('1234');
      expect(scoreStyle.color).toBe(twilightColors.primary);
      expect(scoreStyle.fontSize).toBe(64);
      expect(scoreStyle.lineHeight).toBe(74);
      expect(scoreStyle.fontFamily).toBe('Fredoka-SemiBold');
      expect(scoreStyle.fontVariant).toEqual(['tabular-nums']);
      expect(scoreStyle.textAlign).toBe('center');
      expect(scoreNode.props.numberOfLines).toBe(1);
      expect(scoreNode.props.adjustsFontSizeToFit).toBe(true);
      expect(scoreNode.props.minimumFontScale).toBe(0.7);
    } finally {
      mounted.unmount();
    }
  });

  it('renders all three supplied statistics for a timeout result', async () => {
    const mounted = await renderResult({
      endReason: 'timeout',
      score: 4_321,
      completedCount: 9,
      personalBest: { bestScore: 8_765 },
    });

    try {
      const texts = textsIn(mounted.container);
      expect(texts).toEqual(
        expect.arrayContaining([
          "Time's Up!",
          'Final score',
          '4321',
          'Puzzles solved',
          '9',
          'Personal best',
          '8765',
        ]),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('uses tabular numerals for both supporting stat values', async () => {
    const mounted = await renderResult();

    try {
      const solved = styleOf(textNode(mounted.container, '7'));
      expect(solved.color).toBe(twilightColors.text);
      expect(solved.fontSize).toBe(typography.heading.fontSize);
      expect(solved.lineHeight).toBe(typography.heading.lineHeight);
      expect(solved.fontVariant).toEqual(['tabular-nums']);

      const best = styleOf(textNode(mounted.container, '900'));
      expect(best.fontSize).toBe(typography.heading.fontSize);
      expect(best.fontVariant).toEqual(['tabular-nums']);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps both supporting statistics in a centered row', async () => {
    const mounted = await renderResult();

    try {
      const stats = findNode(
        mounted.container,
        (node) =>
          node.type === 'View' &&
          styleOf(node).flexDirection === 'row' &&
          styleOf(node).justifyContent === 'space-around',
      );
      expect(stats).not.toBeNull();
      expect(styleOf(stats as RendererNode).gap).toBe(spacing.md);
    } finally {
      mounted.unmount();
    }
  });
});

describe('EndlessResultScreen personal best badge', () => {
  it('shows the mint success Badge only for a saved new personal best', async () => {
    const mounted = await renderResult({ isNewBest: true, saveStatus: 'saved' });

    try {
      const badge = findByTestID(mounted.container, 'endless-result-new-best');
      const badgeStyle = styleOf(badge);

      expect(badgeStyle.backgroundColor).toBe(`${twilightColors.success}14`);
      expect(badgeStyle.borderColor).toBe(`${twilightColors.success}66`);
      expect(textOf(badge)).toBe('New Personal Best');
      expect(styleOf(findNode(badge, (node) => node.type === 'Text') as RendererNode).color).toBe(
        twilightColors.success,
      );
    } finally {
      mounted.unmount();
    }
  });

  it('does not show the badge while the new best is still saving', async () => {
    const mounted = await renderResult({ isNewBest: true, saveStatus: 'saving' });

    try {
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'endless-result-new-best'),
      ).toBeNull();
      expect(textsIn(mounted.container)).not.toContain('New Personal Best');
    } finally {
      mounted.unmount();
    }
  });

  it('does not show the badge for an ordinary saved run', async () => {
    const mounted = await renderResult({ isNewBest: false, saveStatus: 'saved' });

    try {
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'endless-result-new-best'),
      ).toBeNull();
      expect(textsIn(mounted.container)).not.toContain('New Personal Best');
    } finally {
      mounted.unmount();
    }
  });
});

describe('EndlessResultScreen save status and actions', () => {
  it('renders the saving status in secondary text', async () => {
    const mounted = await renderResult({ saveStatus: 'saving' });

    try {
      const status = styleOf(textNode(mounted.container, 'Saving best…'));
      expect(status.color).toBe(twilightColors.textSecondary);
    } finally {
      mounted.unmount();
    }
  });

  it('renders the save error in the error color without the saving status', async () => {
    const mounted = await renderResult({ saveStatus: 'save-error' });

    try {
      const status = textNode(mounted.container, 'Best score could not be saved');
      expect(styleOf(status).color).toBe(twilightColors.error);
      expect(textsIn(mounted.container)).not.toContain('Saving best…');
    } finally {
      mounted.unmount();
    }
  });

  it('orders Play Again before Modes and uses the shared button variants', async () => {
    const onPlayAgain = jest.fn();
    const onExitToModes = jest.fn();
    const mounted = await renderResult({ onPlayAgain, onExitToModes });

    try {
      expect(roleButtons(mounted.container).map(textOf)).toEqual(['Play Again', 'Modes']);

      const playAgainStyle = styleOf(findByTestID(mounted.container, 'endless-result-play-again'));
      expect(playAgainStyle.backgroundColor).toBe(twilightColors.primary);
      expect(playAgainStyle.backgroundColor).not.toBe(twilightColors.success);
      expect(playAgainStyle.borderColor).toBe(twilightColors.primaryEdge);
      expect(playAgainStyle.minHeight).toBe(52);

      const modesStyle = styleOf(findByTestID(mounted.container, 'endless-result-modes'));
      expect(modesStyle.backgroundColor).toBe(twilightColors.surface);
      expect(modesStyle.borderColor).toBe(twilightColors.borderStrong);
      expect(modesStyle.minHeight).toBe(52);

      expect(styleOf(textNode(mounted.container, 'Play Again')).color).toBe(
        twilightColors.textOnAccent,
      );

      await press(findByTestID(mounted.container, 'endless-result-play-again'));
      expect(onPlayAgain).toHaveBeenCalledTimes(1);
      expect(onExitToModes).not.toHaveBeenCalled();

      await press(findByTestID(mounted.container, 'endless-result-modes'));
      expect(onExitToModes).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });
});

describe('EndlessResultScreen end reasons and reveal structure', () => {
  it('keeps the timeout title distinct from the quit title', async () => {
    const timeout = await renderResult({ endReason: 'timeout' });
    try {
      expect(textsIn(timeout.container)).toContain("Time's Up!");
      expect(textsIn(timeout.container)).not.toContain('Run Ended');
    } finally {
      timeout.unmount();
    }

    const quit = await renderResult({ endReason: 'quit' });
    try {
      expect(textsIn(quit.container)).toContain('Run Ended');
      expect(textsIn(quit.container)).not.toContain("Time's Up!");
    } finally {
      quit.unmount();
    }
  });

  it('reveals exactly the hero, two stats, and two actions when revealContent is on', () => {
    const html = renderToStaticMarkup(
      React.createElement(EndlessResultScreen, {
        endReason: 'quit',
        score: 1_234,
        completedCount: 7,
        personalBest: { bestScore: 900 },
        loadStatus: 'ready',
        saveStatus: 'saved',
        isNewBest: false,
        onPlayAgain: () => undefined,
        onExitToModes: () => undefined,
        revealContent: true,
      }),
    );

    expect(countOccurrences(html, 'opacity:0')).toBe(1 + 1 + 2);
    expect(html).toContain('Final score');
    expect(html).toContain('Puzzles solved');
    expect(html).toContain('Personal best');
  });
});

describe('EndlessResultScreen statistics layout structure', () => {
  it('keeps both stat cells as direct flex children of the row when revealed', async () => {
    const mounted = await renderResult({ revealContent: true });

    try {
      const statsRow = findStatsRow(mounted.container);
      expect(styleOf(statsRow).gap).toBe(spacing.md);

      const cells = elementChildren(statsRow);
      expect(cells).toHaveLength(2);

      for (const cell of cells) {
        expect(cell.type).toBe('View');
        // `flex: 1` must resolve against the horizontal row, not an inserted
        // auto-height wrapper.
        expect(styleOf(cell).flex).toBe(1);
        expect(styleOf(cell).opacity).toBeUndefined();
      }

      expect(textsIn(cells[0]!)).toEqual(['Puzzles solved', '7']);
      expect(textsIn(cells[1]!)).toEqual(['Personal best', '900']);
    } finally {
      mounted.unmount();
    }
  });

  it('reveals the whole statistics row as one group with a single opacity layer', async () => {
    const mounted = await renderResult({ revealContent: true });

    try {
      const statsRow = findStatsRow(mounted.container);
      const revealWrapper = parentOf(mounted.container, statsRow);
      expect(revealWrapper).not.toBeNull();

      const wrapper = revealWrapper as RendererNode;
      expect(styleOf(wrapper).opacity).toBe(0);
      // Exactly one wrapper, and it contains the whole row, not one per cell.
      expect(elementChildren(wrapper)).toEqual([statsRow]);

      const outer = parentOf(mounted.container, wrapper);
      expect(outer).not.toBeNull();
      expect(styleOf(outer as RendererNode).width).toBe('100%');
      expect(styleOf(outer as RendererNode).maxWidth).toBe(380);
      expect(styleOf(outer as RendererNode).opacity).toBeUndefined();
    } finally {
      mounted.unmount();
    }
  });

  it('renders the timeout statistics row flat with both direct cells', async () => {
    const mounted = await renderResult({
      endReason: 'timeout',
      score: 4_321,
      completedCount: 9,
      personalBest: { bestScore: 8_765 },
    });

    try {
      const statsRow = findStatsRow(mounted.container);
      const rowParent = parentOf(mounted.container, statsRow);
      expect(rowParent).not.toBeNull();
      // The flat path has no reveal wrapper at all.
      expect(styleOf(rowParent as RendererNode).opacity).toBeUndefined();
      expect(styleOf(rowParent as RendererNode).width).toBe('100%');
      expect(styleOf(rowParent as RendererNode).maxWidth).toBe(380);

      const cells = elementChildren(statsRow);
      expect(cells).toHaveLength(2);
      expect(styleOf(cells[0]!).flex).toBe(1);
      expect(styleOf(cells[1]!).flex).toBe(1);
      expect(textsIn(cells[0]!)).toEqual(['Puzzles solved', '9']);
      expect(textsIn(cells[1]!)).toEqual(['Personal best', '8765']);
    } finally {
      mounted.unmount();
    }
  });
});
