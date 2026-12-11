import * as React from 'react';

import { ModeSelectScreen } from '../../src/ui/ModeSelectScreen';
import {
  findByTestID,
  findNode,
  findNodes,
  press,
  pressIn,
  renderTree,
  styleOf,
  textOf,
  textsIn,
  type RendererNode,
} from '../support/testRenderer';

const CLASSIC_LABEL = 'Classic. 999 levels, no timer.';
const ENDLESS_LABEL =
  'Endless Series. Solve as many puzzles as you can before time runs out.';

function renderModes(
  onSelectClassic = jest.fn(),
  onSelectEndless = jest.fn(),
  onOpenSettings?: () => void,
) {
  return renderTree(
    React.createElement(ModeSelectScreen, {
      onSelectClassic,
      onSelectEndless,
      ...(onOpenSettings === undefined ? {} : { onOpenSettings }),
    }),
  );
}

function textNode(root: RendererNode, value: string): RendererNode {
  const node = findNode(root, (candidate) => candidate.type === 'Text' && textOf(candidate) === value);
  if (node === null) {
    throw new Error(`Expected a text node with "${value}".`);
  }
  return node;
}

function roleButtons(root: RendererNode): RendererNode[] {
  return findNodes(root, (node) => node.props.accessibilityRole === 'button');
}

describe('ModeSelectScreen Twilight layout', () => {
  it('keeps both modes available with their visible labels', async () => {
    const mounted = await renderModes();

    const texts = textsIn(mounted.container);
    expect(findByTestID(mounted.container, 'brand-logo').props.accessibilityLabel).toBe('Rectuzzle');
    for (const label of [
      'Rectangle Puzzle',
      'Choose a mode',
      'Classic',
      'Endless Series',
      '999 Levels · No Timer',
      'Solve puzzles before time runs out.',
      'No timer',
      'Timed',
      'Take your time',
      'Beat the clock',
    ]) {
      expect(texts).toContain(label);
    }

    expect(findByTestID(mounted.container, 'mode-classic-card')).toBeTruthy();
    expect(findByTestID(mounted.container, 'mode-endless-card')).toBeTruthy();

    mounted.unmount();
  });

  it('exposes exactly two accessible mode cards with the preserved labels', async () => {
    const mounted = await renderModes();

    const buttons = roleButtons(mounted.container);
    expect(buttons).toHaveLength(2);

    const classic = findByTestID(mounted.container, 'mode-classic-card');
    expect(classic.props.accessibilityRole).toBe('button');
    expect(classic.props.accessibilityLabel).toBe(CLASSIC_LABEL);
    expect(classic.props.accessibilityHint).toBe('Starts the untimed Classic mode.');
    expect(classic.props.accessibilityState).toEqual({ disabled: false });

    const endless = findByTestID(mounted.container, 'mode-endless-card');
    expect(endless.props.accessibilityRole).toBe('button');
    expect(endless.props.accessibilityLabel).toBe(ENDLESS_LABEL);
    expect(endless.props.accessibilityHint).toBe('Starts a timed Endless run.');
    expect(endless.props.accessibilityState).toEqual({ disabled: false });

    mounted.unmount();
  });

  it('calls only the Classic callback when the Classic card is pressed', async () => {
    const onSelectClassic = jest.fn();
    const onSelectEndless = jest.fn();
    const mounted = await renderModes(onSelectClassic, onSelectEndless);

    await press(findByTestID(mounted.container, 'mode-classic-card'));

    expect(onSelectClassic).toHaveBeenCalledTimes(1);
    expect(onSelectEndless).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('calls only the Endless callback when the Endless card is pressed', async () => {
    const onSelectClassic = jest.fn();
    const onSelectEndless = jest.fn();
    const mounted = await renderModes(onSelectClassic, onSelectEndless);

    await press(findByTestID(mounted.container, 'mode-endless-card'));

    expect(onSelectEndless).toHaveBeenCalledTimes(1);
    expect(onSelectClassic).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('composes the cards from the shared Surface primitive', async () => {
    const mounted = await renderModes();

    for (const testID of ['mode-classic-card', 'mode-endless-card']) {
      const style = styleOf(findByTestID(mounted.container, testID));
      expect(style.padding).toBe(16);
      expect(style.borderRadius).toBe(16);
      expect(style.borderWidth).toBe(1);
      expect(style.backgroundColor).toBe('#241E3B');
      expect(style.borderColor).toBe('#3A3157');
      expect(style.shadowOpacity).toBe(0.24);
      expect(style.elevation).toBe(4);
    }

    mounted.unmount();
  });

  it('marks Classic with the mint success badge and Endless with the apricot primary badge', async () => {
    const mounted = await renderModes();

    const classicBadge = styleOf(findByTestID(mounted.container, 'mode-classic-badge'));
    expect(classicBadge.backgroundColor).toBe('#58DFA6');
    expect(classicBadge.borderRadius).toBe(999);
    expect(textOf(findByTestID(mounted.container, 'mode-classic-badge'))).toBe('No timer');

    const endlessBadge = styleOf(findByTestID(mounted.container, 'mode-endless-badge'));
    expect(endlessBadge.backgroundColor).toBe('#FFB26B');
    expect(endlessBadge.borderRadius).toBe(999);
    expect(textOf(findByTestID(mounted.container, 'mode-endless-badge'))).toBe('Timed');

    mounted.unmount();
  });

  it('applies the Twilight palette to the screen, header, and play cues', async () => {
    const mounted = await renderModes();

    const screen = styleOf(mounted.container.children[0] as RendererNode);
    expect(screen.backgroundColor).toBe('#141024');

    for (const letter of ['R', 'E', 'C', 'T', 'U', 'Z', 'L']) {
      expect(styleOf(textNode(mounted.container, letter)).color).toBe('#1A1024');
    }
    expect(styleOf(textNode(mounted.container, 'Rectangle Puzzle')).color).toBe('#8C84A6');
    expect(styleOf(textNode(mounted.container, 'Choose a mode')).color).toBe('#B9B2CE');
    expect(styleOf(textNode(mounted.container, '999 Levels · No Timer')).color).toBe('#B9B2CE');
    expect(styleOf(textNode(mounted.container, 'Take your time')).color).toBe('#8C84A6');
    expect(styleOf(textNode(mounted.container, 'Play →')).color).toBe('#FFB26B');

    mounted.unmount();
  });

  it('preserves the staggered entrance wrappers', async () => {
    const mounted = await renderModes();

    const hidden = findNodes(
      mounted.container,
      (node) => styleOf(node).opacity === 0,
    );
    // 2 staggered mode cards + 3 logo pieces waiting for their drop-in.
    expect(hidden).toHaveLength(5);

    mounted.unmount();
  });

  it('keeps the pressed card feedback on the raised Twilight surface', async () => {
    const mounted = await renderModes();

    await pressIn(findByTestID(mounted.container, 'mode-classic-card'));

    const style = styleOf(findByTestID(mounted.container, 'mode-classic-card'));
    expect(style.backgroundColor).toBe('#2E2749');
    expect(style.borderColor).toBe('#4B4070');

    mounted.unmount();
  });

  it('exposes a single Settings entry when provided', async () => {
    const onOpenSettings = jest.fn();
    const mounted = await renderModes(jest.fn(), jest.fn(), onOpenSettings);

    const settings = findByTestID(mounted.container, 'mode-settings-button');
    expect(settings.props.accessibilityRole).toBe('button');
    expect(settings.props.accessibilityLabel).toBe('Settings');

    await press(settings);

    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(roleButtons(mounted.container)).toHaveLength(3);

    mounted.unmount();
  });

  it('renders the Settings entry as a circular top-left gear button', async () => {
    const mounted = await renderModes(jest.fn(), jest.fn(), jest.fn());

    // The gear lives in a real top row (not an absolute overlay), so the
    // centered title and cards can never collide with it.
    const screen = mounted.container.children[0] as RendererNode;
    const bar = screen.children[0] as RendererNode;
    expect(bar.props.testID).toBe('mode-settings-bar');
    const barStyle = styleOf(bar);
    expect(barStyle.width).toBe('100%');
    expect(barStyle.height).toBe(48);
    expect(barStyle.alignItems).toBe('flex-start');
    expect(barStyle.marginTop).toBeGreaterThan(0);

    const settings = findByTestID(mounted.container, 'mode-settings-button');
    expect(bar.children).toContain(settings);

    const style = styleOf(settings);
    expect(style.width).toBe(48);
    expect(style.height).toBe(48);
    expect(style.borderRadius).toBe(999);
    expect(style.backgroundColor).toBe('#241E3B');
    expect(style.borderColor).toBe('#3A3157');
    expect(style.borderWidth).toBe(1);
    expect(settings.props.hitSlop).toBe(8);

    expect(settings.props.accessibilityRole).toBe('button');
    expect(settings.props.accessibilityLabel).toBe('Settings');
    expect(settings.props.accessibilityHint).toBe(
      'Opens feedback, accessibility and tutorial settings.',
    );
    expect(settings.props.accessibilityState).toEqual({ disabled: false });

    const icon = findByTestID(mounted.container, 'mode-settings-icon');
    expect(icon.props.accessibilityElementsHidden).toBe(true);
    expect(icon.props.importantForAccessibility).toBe('no-hide-descendants');

    expect(textsIn(mounted.container)).not.toContain('Ayarlar');

    mounted.unmount();
  });

  it('keeps the gear press feedback on the raised Twilight surface', async () => {
    const mounted = await renderModes(jest.fn(), jest.fn(), jest.fn());
    const settings = findByTestID(mounted.container, 'mode-settings-button');

    await pressIn(settings);

    const style = styleOf(settings);
    expect(style.backgroundColor).toBe('#2E2749');
    expect(style.borderColor).toBe('#4B4070');

    mounted.unmount();
  });
});
