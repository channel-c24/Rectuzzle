import * as React from 'react';
import { Text } from 'react-native';

import { HudPanel } from '../../src/ui/components/HudPanel';
import { radii, spacing, twilightColors } from '../../src/ui/theme';
import {
  findByTestID,
  findNodes,
  renderTree,
  styleOf,
  textOf,
} from '../support/testRenderer';

describe('HudPanel', () => {
  it('renders children unchanged in a relative layout root', async () => {
    const mounted = await renderTree(
      React.createElement(HudPanel, {
        testID: 'hud-panel',
        children: React.createElement(Text, { testID: 'hud-child' }, 'HUD content'),
      }),
    );

    const root = findByTestID(mounted.container, 'hud-panel');
    expect(textOf(findByTestID(mounted.container, 'hud-child'))).toBe('HUD content');
    expect(styleOf(root).position).toBe('relative');
    expect(styleOf(root).padding).toBeUndefined();
    expect(styleOf(root).margin).toBeUndefined();
    expect(styleOf(root).height).toBeUndefined();
    expect(styleOf(root).width).toBeUndefined();

    mounted.unmount();
  });

  it('places an absolute hairline backdrop behind the content', async () => {
    const mounted = await renderTree(
      React.createElement(HudPanel, { testID: 'hud-panel', children: 'content' }),
    );

    const slot = findByTestID(mounted.container, 'hud-panel-backdrop-slot');
    const slotStyle = styleOf(slot);
    expect(slotStyle.position).toBe('absolute');
    expect(slotStyle.top).toBe(-spacing.sm);
    expect(slotStyle.right).toBe(-spacing.md);
    expect(slotStyle.bottom).toBe(-spacing.sm);
    expect(slotStyle.left).toBe(-spacing.md);

    const backdrop = findByTestID(mounted.container, 'hud-panel-backdrop');
    const backdropStyle = styleOf(backdrop);
    expect(backdropStyle.backgroundColor).toBe(twilightColors.surface);
    expect(backdropStyle.borderColor).toBe(twilightColors.borderSubtle);
    expect(backdropStyle.borderColor).toBe(twilightColors.borderSubtle);
    expect(backdropStyle.borderTopColor).toBeUndefined();
    expect(backdropStyle.borderWidth).toBe(1);
    expect(backdropStyle.borderRadius).toBe(radii.lg);

    mounted.unmount();
  });

  it('keeps the backdrop non-interactive and hidden from accessibility', async () => {
    const mounted = await renderTree(
      React.createElement(HudPanel, { testID: 'hud-panel', children: 'content' }),
    );

    const slot = findByTestID(mounted.container, 'hud-panel-backdrop-slot');
    expect(slot.props.pointerEvents).toBe('none');
    expect(slot.props.accessibilityElementsHidden).toBe(true);
    expect(slot.props.importantForAccessibility).toBe('no-hide-descendants');

    mounted.unmount();
  });

  it('does not generate backdrop test IDs when no panel test ID is provided', async () => {
    const mounted = await renderTree(
      React.createElement(HudPanel, { children: 'content' }),
    );

    const backdropIDs = findNodes(
      mounted.container,
      (node) =>
        typeof node.props.testID === 'string' && node.props.testID.includes('-backdrop'),
    );
    expect(backdropIDs).toHaveLength(0);

    mounted.unmount();
  });
});
