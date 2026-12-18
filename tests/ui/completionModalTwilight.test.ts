let mockReduceMotion = false;

jest.mock('../../src/ui/useReducedMotion', () => ({
  useReducedMotion: () => mockReduceMotion,
}));

import * as React from 'react';
import { act } from 'react';

import { CompletionModal } from '../../src/ui/CompletionModal';
import { radii, shadows, spacing, twilightColors, typography } from '../../src/ui/theme';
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

type CompletionModalProps = React.ComponentProps<typeof CompletionModal>;

// CompletionModal renders with the English fallback when no provider is mounted.
const COMPLETION_TITLE = 'Level Complete!';
const NEXT_LEVEL_MESSAGE = 'You can move on to the next level.';
const NEXT_LEVEL_LABEL = 'Next Level';
const LEVELS_LABEL = 'Levels';
const ALL_LEVELS_MESSAGE = 'All levels complete!';

function renderModal(overrides: Partial<CompletionModalProps> = {}) {
  return renderTree(
    React.createElement(CompletionModal, {
      visible: true,
      hasNextLevel: true,
      onNextLevel: jest.fn(),
      onLevels: jest.fn(),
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

describe('CompletionModal Twilight presentation', () => {
  it('uses the shared modal backdrop and Surface card treatment', async () => {
    const mounted = await renderModal();

    try {
      const backdrop = findNode(
        mounted.container,
        (candidate) => styleOf(candidate).backgroundColor === twilightColors.modalBackdrop,
      );
      expect(backdrop).not.toBeNull();

      // A bottom sheet: raised surface, rounded top corners only.
      const cardStyle = styleOf(findByTestID(mounted.container, 'completion-modal-card'));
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

  it('keeps the completion copy and typography hierarchy', async () => {
    const mounted = await renderModal();

    try {
      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining([COMPLETION_TITLE, NEXT_LEVEL_MESSAGE, NEXT_LEVEL_LABEL, LEVELS_LABEL]),
      );

      const title = styleOf(textNode(mounted.container, COMPLETION_TITLE));
      expect(title.color).toBe(twilightColors.text);
      expect(title.fontSize).toBe(typography.title.fontSize);
      expect(title.lineHeight).toBe(typography.title.lineHeight);
      expect(title.fontFamily).toBe(typography.title.fontFamily);

      const message = styleOf(textNode(mounted.container, NEXT_LEVEL_MESSAGE));
      expect(message.color).toBe(twilightColors.textSecondary);
      expect(message.fontSize).toBe(typography.body.fontSize);
      expect(message.lineHeight).toBe(typography.body.lineHeight);
    } finally {
      mounted.unmount();
    }
  });

  it('renders the Next action first as the apricot primary button and Levels second', async () => {
    const mounted = await renderModal();

    try {
      expect(roleButtons(mounted.container).map(textOf)).toEqual([
        NEXT_LEVEL_LABEL,
        LEVELS_LABEL,
      ]);

      const nextStyle = styleOf(findByTestID(mounted.container, 'completion-next-button'));
      expect(nextStyle.backgroundColor).toBe(twilightColors.primary);
      expect(nextStyle.borderColor).toBe(twilightColors.primaryEdge);
      expect(nextStyle.minHeight).toBe(52);

      // With a next level waiting, Levels steps back as a quiet text button.
      const levelsStyle = styleOf(findByTestID(mounted.container, 'completion-levels-button'));
      expect(levelsStyle.backgroundColor).toBe('transparent');
      expect(levelsStyle.minHeight).toBe(52);

      const nextLabel = styleOf(textNode(mounted.container, NEXT_LEVEL_LABEL));
      expect(nextLabel.color).toBe(twilightColors.textOnAccent);
    } finally {
      mounted.unmount();
    }
  });

  it('preserves the action callbacks', async () => {
    const onNextLevel = jest.fn();
    const onLevels = jest.fn();
    const mounted = await renderModal({ onNextLevel, onLevels });

    try {
      await press(findByTestID(mounted.container, 'completion-next-button'));
      expect(onNextLevel).toHaveBeenCalledTimes(1);
      expect(onLevels).not.toHaveBeenCalled();

      await press(findByTestID(mounted.container, 'completion-levels-button'));
      expect(onLevels).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('hides the Next action and shows the all-levels message on the final level', async () => {
    const onNextLevel = jest.fn();
    const mounted = await renderModal({ hasNextLevel: false, onNextLevel });

    try {
      expect(findNode(mounted.container, (node) => node.props.testID === 'completion-next-button')).toBeNull();
      expect(findByTestID(mounted.container, 'completion-levels-button')).toBeDefined();
      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining([COMPLETION_TITLE, ALL_LEVELS_MESSAGE, LEVELS_LABEL]),
      );
      expect(textsIn(mounted.container)).not.toContain(NEXT_LEVEL_LABEL);

      await press(findByTestID(mounted.container, 'completion-levels-button'));
      expect(onNextLevel).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('renders the earned star rating without changing the completion copy', async () => {
    const mounted = await renderModal({ stars: 2 });

    try {
      const stars = findByTestID(mounted.container, 'completion-stars');
      expect(textOf(stars)).toBe('★★☆');
      expect(stars.props.accessibilityLabel).toBe('2 / 3 stars');
      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining([COMPLETION_TITLE, NEXT_LEVEL_MESSAGE, NEXT_LEVEL_LABEL, LEVELS_LABEL]),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('omits the star row when no rating is provided', async () => {
    const mounted = await renderModal();

    try {
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'completion-stars'),
      ).toBeNull();
      expect(textsIn(mounted.container).some((text) => /[★☆]/.test(text))).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('routes the native close request to the Levels action', async () => {
    const onLevels = jest.fn();
    const mounted = await renderModal({ onLevels });

    try {
      const modal = modalNode(mounted.container);
      const onRequestClose = modal.props.onRequestClose as (() => void) | undefined;
      expect(onRequestClose).toBeDefined();

      await act(async () => {
        onRequestClose?.();
      });

      expect(onLevels).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('does not render the modal content while it is not visible', async () => {
    const mounted = await renderModal({ visible: false });

    try {
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'completion-modal-card'),
      ).toBeNull();
      expect(textsIn(mounted.container)).not.toContain(COMPLETION_TITLE);
    } finally {
      mounted.unmount();
    }
  });
});

describe('CompletionModal Reduced Motion', () => {
  it('keeps the native fade when Reduced Motion is off', async () => {
    mockReduceMotion = false;
    const mounted = await renderModal();

    try {
      expect(modalNode(mounted.container).props.animationType).toBe('fade');
    } finally {
      mounted.unmount();
    }
  });

  it('skips the native fade when Reduced Motion is on', async () => {
    mockReduceMotion = true;
    const mounted = await renderModal();

    try {
      expect(modalNode(mounted.container).props.animationType).toBe('none');
      expect(findByTestID(mounted.container, 'completion-modal-card')).toBeDefined();
    } finally {
      mounted.unmount();
    }
  });
});
