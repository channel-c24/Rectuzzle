import * as React from 'react';
import { Text } from 'react-native';

import { Button, type ButtonVariant } from '../../src/ui/components/Button';
import {
  findNode,
  press,
  pressIn,
  renderTree,
  styleOf,
  textOf,
  type RendererNode,
} from '../support/testRenderer';

interface VariantCase {
  readonly variant: ButtonVariant;
  readonly background: string;
  readonly border: string;
  readonly text: string;
  readonly pressedBackground: string;
  readonly pressedBorder: string;
}

const VARIANT_CASES: readonly VariantCase[] = [
  {
    variant: 'primary',
    background: '#FFB26B',
    border: '#FFB26B',
    text: '#1A1024',
    pressedBackground: '#F09A52',
    pressedBorder: '#F09A52',
  },
  {
    variant: 'secondary',
    background: '#241E3B',
    border: '#3A3157',
    text: '#F4F1FA',
    pressedBackground: '#2E2749',
    pressedBorder: '#4B4070',
  },
  {
    variant: 'ghost',
    background: 'transparent',
    border: 'transparent',
    text: '#F4F1FA',
    pressedBackground: '#241E3B',
    pressedBorder: '#241E3B',
  },
  {
    variant: 'destructive',
    background: '#241E3B',
    border: '#F2707E',
    text: '#F2707E',
    pressedBackground: 'rgba(242, 112, 126, 0.16)',
    pressedBorder: '#F2707E',
  },
];

function buttonNode(root: RendererNode): RendererNode {
  const button = findNode(root, (node) => node.props.accessibilityRole === 'button');
  if (button === null) {
    throw new Error('Expected a button node.');
  }
  return button;
}

function labelNode(button: RendererNode): RendererNode {
  const label = findNode(button, (node) => node.type === 'Text');
  if (label === null) {
    throw new Error('Expected a text label inside the button.');
  }
  return label;
}

describe('Button', () => {
  for (const entry of VARIANT_CASES) {
    it(`renders the ${entry.variant} variant with the Twilight palette`, async () => {
      const mounted = await renderTree(
        React.createElement(Button, {
          label: 'Continue',
          onPress: () => undefined,
          variant: entry.variant,
        }),
      );

      const button = buttonNode(mounted.container);
      const style = styleOf(button);
      expect(style.minHeight).toBe(48);
      expect(style.paddingHorizontal).toBe(20);
      expect(style.borderRadius).toBe(12);
      expect(style.backgroundColor).toBe(entry.background);
      expect(style.borderColor).toBe(entry.border);

      const label = labelNode(button);
      expect(textOf(label)).toBe('Continue');
      expect(styleOf(label).color).toBe(entry.text);

      mounted.unmount();
    });

    it(`renders the ${entry.variant} pressed state`, async () => {
      const mounted = await renderTree(
        React.createElement(Button, {
          label: 'Continue',
          onPress: () => undefined,
          variant: entry.variant,
        }),
      );

      await pressIn(buttonNode(mounted.container));

      const pressed = styleOf(buttonNode(mounted.container));
      expect(pressed.backgroundColor).toBe(entry.pressedBackground);
      expect(pressed.borderColor).toBe(entry.pressedBorder);

      mounted.unmount();
    });
  }

  it('defaults to the primary variant', async () => {
    const mounted = await renderTree(
      React.createElement(Button, { label: 'Continue', onPress: () => undefined }),
    );

    expect(styleOf(buttonNode(mounted.container)).backgroundColor).toBe('#FFB26B');

    mounted.unmount();
  });

  it('calls onPress when pressed', async () => {
    const onPress = jest.fn();
    const mounted = await renderTree(React.createElement(Button, { label: 'Continue', onPress }));

    await press(buttonNode(mounted.container));

    expect(onPress).toHaveBeenCalledTimes(1);

    mounted.unmount();
  });

  it('blocks presses when disabled and uses the muted palette', async () => {
    const onPress = jest.fn();
    const mounted = await renderTree(
      React.createElement(Button, { label: 'Continue', onPress, disabled: true }),
    );

    const button = buttonNode(mounted.container);
    const style = styleOf(button);
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    expect(style.backgroundColor).toBe('#1A1530');
    expect(style.borderColor).toBe('#3A3157');
    expect(styleOf(labelNode(button)).color).toBe('#8C84A6');

    await press(button);

    expect(onPress).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('keeps the destructive variant muted when disabled', async () => {
    const mounted = await renderTree(
      React.createElement(Button, {
        label: 'Quit Run',
        onPress: () => undefined,
        variant: 'destructive',
        disabled: true,
      }),
    );

    const button = buttonNode(mounted.container);
    const style = styleOf(button);
    expect(style.backgroundColor).toBe('#1A1530');
    expect(style.borderColor).toBe('#3A3157');
    expect(styleOf(labelNode(button)).color).toBe('#8C84A6');

    mounted.unmount();
  });

  it('exposes accessible button semantics', async () => {
    const mounted = await renderTree(
      React.createElement(Button, {
        label: 'Continue',
        onPress: () => undefined,
        accessibilityLabel: 'Continue to the next level',
        accessibilityHint: 'Loads the next puzzle',
      }),
    );

    const button = buttonNode(mounted.container);
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Continue to the next level');
    expect(button.props.accessibilityHint).toBe('Loads the next puzzle');
    expect(button.props.accessibilityState).toEqual({ disabled: false });

    mounted.unmount();
  });

  it('falls back to the visible label for its accessibility label', async () => {
    const mounted = await renderTree(
      React.createElement(Button, { label: 'Continue', onPress: () => undefined }),
    );

    expect(buttonNode(mounted.container).props.accessibilityLabel).toBe('Continue');

    mounted.unmount();
  });

  it('renders optional leading and trailing icons around the label', async () => {
    const mounted = await renderTree(
      React.createElement(Button, {
        label: 'Continue',
        onPress: () => undefined,
        leadingIcon: React.createElement(Text, { testID: 'leading-icon' }, '←'),
        trailingIcon: React.createElement(Text, { testID: 'trailing-icon' }, '→'),
      }),
    );

    const button = buttonNode(mounted.container);
    expect(findNode(button, (node) => node.props.testID === 'leading-icon')).not.toBeNull();
    expect(findNode(button, (node) => node.props.testID === 'trailing-icon')).not.toBeNull();
    expect(textOf(button)).toBe('←Continue→');

    mounted.unmount();
  });
});
