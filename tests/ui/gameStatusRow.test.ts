import * as React from 'react';
import { Text } from 'react-native';

import { GameStatusRow, type HudTone } from '../../src/ui/components/GameStatusRow';
import { spacing, twilightColors } from '../../src/ui/theme';
import {
  findByTestID,
  findNode,
  findNodes,
  renderTree,
  styleOf,
  textOf,
  type RendererNode,
} from '../support/testRenderer';

function textNode(root: RendererNode, text: string): RendererNode {
  const found = findNode(root, (node) => node.type === 'Text' && textOf(node) === text);
  if (found === null) {
    throw new Error(`Expected text "${text}".`);
  }
  return found;
}

function renderRow(overrides: Partial<React.ComponentProps<typeof GameStatusRow>> = {}) {
  return renderTree(
    React.createElement(GameStatusRow, {
      placedCount: 3,
      message: 'Rectangle placed.',
      tone: 'info' as HudTone,
      width: 320,
      maxWidth: 460,
      testID: 'game-status',
      ...overrides,
    }),
  );
}

describe('GameStatusRow', () => {
  it('renders the placed count and feedback without adding layout padding', async () => {
    const mounted = await renderRow();

    const root = findByTestID(mounted.container, 'game-status');
    const rootStyle = styleOf(root);
    expect(rootStyle.width).toBe(320);
    expect(rootStyle.maxWidth).toBe(460);
    expect(rootStyle.flexDirection).toBe('row');
    expect(rootStyle.alignItems).toBe('center');
    expect(rootStyle.justifyContent).toBe('space-between');
    expect(rootStyle.gap).toBe(spacing.md);
    expect(rootStyle.padding).toBeUndefined();
    expect(rootStyle.margin).toBeUndefined();

    expect(textOf(textNode(mounted.container, '3 placed'))).toBe('3 placed');
    const feedback = textNode(mounted.container, 'Rectangle placed.');
    expect(feedback.props.numberOfLines).toBe(2);
    expect(styleOf(feedback).opacity).toBe(1);

    mounted.unmount();
  });

  it.each([
    ['info', twilightColors.textSecondary],
    ['success', twilightColors.success],
    ['error', twilightColors.error],
  ] as const)('maps the %s tone to its Twilight color', async (tone, color) => {
    const mounted = await renderRow({ tone });
    const feedback = textNode(mounted.container, 'Rectangle placed.');

    expect(styleOf(feedback).color).toBe(color);

    mounted.unmount();
  });

  it.each([
    ['undefined', undefined],
    ['empty', ''],
  ] as const)('omits the feedback text entirely when message is %s', async (_label, message) => {
    const mounted = await renderRow({ message });

    const texts = findNodes(mounted.container, (node) => node.type === 'Text').map(textOf);
    expect(texts).toEqual(['3 placed']);

    mounted.unmount();
  });

  it('keeps the feedback silent and the penalty notice live during removal', async () => {
    const mounted = await renderRow({ overlayLabel: '−100' });
    const feedback = textNode(mounted.container, 'Rectangle placed.');
    expect(styleOf(feedback).opacity).toBe(0);

    const overlay = findNode(
      mounted.container,
      (node) =>
        styleOf(node).position === 'absolute' && styleOf(node).alignItems === 'flex-end',
    );
    expect(overlay).not.toBeNull();
    expect(overlay!.props.pointerEvents).toBe('none');

    const notice = textNode(mounted.container, '−100');
    expect(styleOf(notice).color).toBe(twilightColors.error);
    expect(notice.props.accessibilityLiveRegion).toBe('polite');

    mounted.unmount();
  });

  it('keeps normal feedback visible without an overlay', async () => {
    const mounted = await renderRow();

    const notices = findNodes(
      mounted.container,
      (node) => node.type === 'Text' && textOf(node) === '−100',
    );
    expect(notices).toHaveLength(0);
    expect(styleOf(textNode(mounted.container, 'Rectangle placed.')).opacity).toBe(1);

    mounted.unmount();
  });

  it('renders an optional accessory beside the feedback', async () => {
    const mounted = await renderRow({
      accessory: React.createElement(Text, { testID: 'row-accessory' }, '★★★'),
    });

    expect(textOf(findByTestID(mounted.container, 'row-accessory'))).toBe('★★★');
    expect(styleOf(textNode(mounted.container, 'Rectangle placed.')).opacity).toBe(1);

    mounted.unmount();
  });
});
