import * as React from 'react';
import { Text } from 'react-native';

import { Surface } from '../../src/ui/components/Surface';
import {
  findNode,
  press,
  pressIn,
  renderTree,
  styleOf,
  textOf,
  type RendererNode,
} from '../support/testRenderer';

function body(): React.ReactElement {
  return React.createElement(Text, null, 'Body');
}

function surfaceNode(root: RendererNode): RendererNode {
  const surface = findNode(root, (node) => node.type === 'View');
  if (surface === null) {
    throw new Error('Expected a surface container.');
  }
  return surface;
}

describe('Surface', () => {
  it('renders a plain Twilight container by default', async () => {
    const mounted = await renderTree(
      React.createElement(Surface, { testID: 'panel', children: body() }),
    );

    const surface = surfaceNode(mounted.container);
    const style = styleOf(surface);
    expect(surface.props.testID).toBe('panel');
    expect(surface.props.accessibilityRole).toBeUndefined();
    expect(style.padding).toBe(16);
    expect(style.borderRadius).toBe(16);
    expect(style.borderWidth).toBe(1);
    expect(style.backgroundColor).toBe('#241E3B');
    expect(style.borderColor).toBe('#3A3157');
    expect(style.shadowOpacity).toBeUndefined();
    expect(style.elevation).toBeUndefined();
    expect(textOf(surface)).toBe('Body');

    mounted.unmount();
  });

  it('applies custom padding and radius', async () => {
    const mounted = await renderTree(
      React.createElement(Surface, { padding: 24, radius: 20, children: body() }),
    );

    const style = styleOf(surfaceNode(mounted.container));
    expect(style.padding).toBe(24);
    expect(style.borderRadius).toBe(20);

    mounted.unmount();
  });

  it('applies the shared card elevation when requested', async () => {
    const mounted = await renderTree(
      React.createElement(Surface, { elevated: true, children: body() }),
    );

    const style = styleOf(surfaceNode(mounted.container));
    expect(style.shadowOpacity).toBe(0.24);
    expect(style.shadowRadius).toBe(12);
    expect(style.elevation).toBe(4);

    mounted.unmount();
  });

  it('becomes an accessible button when given onPress', async () => {
    const onPress = jest.fn();
    const mounted = await renderTree(
      React.createElement(Surface, {
        onPress,
        accessibilityLabel: 'Classic mode',
        accessibilityHint: 'Starts the untimed mode',
        children: body(),
      }),
    );

    const surface = surfaceNode(mounted.container);
    expect(surface.props.accessibilityRole).toBe('button');
    expect(surface.props.accessibilityLabel).toBe('Classic mode');
    expect(surface.props.accessibilityHint).toBe('Starts the untimed mode');
    expect(surface.props.accessibilityState).toEqual({ disabled: false });

    await press(surface);

    expect(onPress).toHaveBeenCalledTimes(1);

    mounted.unmount();
  });

  it('uses the raised surface while pressed', async () => {
    const mounted = await renderTree(
      React.createElement(Surface, { onPress: () => undefined, children: body() }),
    );

    await pressIn(surfaceNode(mounted.container));

    const style = styleOf(surfaceNode(mounted.container));
    expect(style.backgroundColor).toBe('#2E2749');
    expect(style.borderColor).toBe('#4B4070');

    mounted.unmount();
  });

  it('supports a custom pressed style', async () => {
    const mounted = await renderTree(
      React.createElement(Surface, {
        onPress: () => undefined,
        pressedStyle: { backgroundColor: '#123456' },
        children: body(),
      }),
    );

    await pressIn(surfaceNode(mounted.container));

    expect(styleOf(surfaceNode(mounted.container)).backgroundColor).toBe('#123456');

    mounted.unmount();
  });

  it('blocks presses and dims when disabled', async () => {
    const onPress = jest.fn();
    const mounted = await renderTree(
      React.createElement(Surface, { onPress, disabled: true, children: body() }),
    );

    const surface = surfaceNode(mounted.container);
    expect(surface.props.accessibilityState).toEqual({ disabled: true });
    expect(styleOf(surface).backgroundColor).toBe('#1A1530');

    await press(surface);

    expect(onPress).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('merges a caller-provided style last', async () => {
    const mounted = await renderTree(
      React.createElement(Surface, { style: { marginTop: 8 }, children: body() }),
    );

    expect(styleOf(surfaceNode(mounted.container)).marginTop).toBe(8);

    mounted.unmount();
  });
});
