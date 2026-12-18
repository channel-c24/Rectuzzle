import * as React from 'react';
import { Text } from 'react-native';

import { Badge, type BadgeVariant } from '../../src/ui/components/Badge';
import {
  findNode,
  renderTree,
  styleOf,
  textOf,
  type RendererNode,
} from '../support/testRenderer';

interface BadgeCase {
  readonly variant: BadgeVariant;
  readonly background: string;
  readonly border: string;
  readonly text: string;
}

const BADGE_CASES: readonly BadgeCase[] = [
  { variant: 'neutral', background: '#222D40', border: '#273245', text: '#B2BBCB' },
  { variant: 'primary', background: '#FFB26B14', border: '#FFB26B66', text: '#FFB26B' },
  { variant: 'success', background: '#43C99814', border: '#43C99866', text: '#43C998' },
];

function badgeNode(root: RendererNode): RendererNode {
  const badge = findNode(root, (node) => node.type === 'View');
  if (badge === null) {
    throw new Error('Expected a badge container.');
  }
  return badge;
}

function badgeLabel(badge: RendererNode): RendererNode {
  const label = findNode(badge, (node) => node.type === 'Text');
  if (label === null) {
    throw new Error('Expected a badge label.');
  }
  return label;
}

describe('Badge', () => {
  for (const entry of BADGE_CASES) {
    it(`renders the ${entry.variant} variant`, async () => {
      const mounted = await renderTree(
        React.createElement(Badge, { label: 'Timed', variant: entry.variant, testID: 'badge' }),
      );

      const badge = badgeNode(mounted.container);
      const style = styleOf(badge);
      expect(badge.props.testID).toBe('badge');
      expect(style.backgroundColor).toBe(entry.background);
      expect(style.borderColor).toBe(entry.border);
      expect(style.borderRadius).toBe(999);

      const label = badgeLabel(badge);
      expect(textOf(label)).toBe('Timed');
      expect(styleOf(label).color).toBe(entry.text);
      expect(styleOf(label).textTransform).toBe('none');

      mounted.unmount();
    });
  }

  it('defaults to the neutral variant', async () => {
    const mounted = await renderTree(React.createElement(Badge, { label: 'Timed' }));

    expect(styleOf(badgeNode(mounted.container)).backgroundColor).toBe('#222D40');

    mounted.unmount();
  });

  it('renders an optional icon before the label', async () => {
    const mounted = await renderTree(
      React.createElement(Badge, {
        label: 'Timed',
        variant: 'primary',
        icon: React.createElement(Text, null, '●'),
      }),
    );

    const badge = badgeNode(mounted.container);
    expect(textOf(badge)).toBe('●Timed');

    mounted.unmount();
  });

  it('merges a caller-provided style last', async () => {
    const mounted = await renderTree(
      React.createElement(Badge, { label: 'Timed', style: { marginLeft: 6 } }),
    );

    expect(styleOf(badgeNode(mounted.container)).marginLeft).toBe(6);

    mounted.unmount();
  });
});
