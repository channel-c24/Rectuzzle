import * as React from 'react';

import type { StarRating as StarRatingValue } from '../../src/state/starRating';
import { StarRating } from '../../src/ui/components/StarRating';
import { twilightColors } from '../../src/ui/theme';
import {
  findByTestID,
  findNode,
  findNodes,
  renderTree,
  styleOf,
  textOf,
} from '../support/testRenderer';

function renderStars(stars: StarRatingValue | null, size?: number) {
  return renderTree(
    React.createElement(StarRating, {
      stars,
      testID: 'stars',
      ...(size === undefined ? {} : { size }),
    }),
  );
}

describe('StarRating', () => {
  it('renders nothing for a null rating', async () => {
    const mounted = await renderStars(null);

    try {
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'stars'),
      ).toBeNull();
      expect(findNodes(mounted.container, (node) => node.type === 'Text')).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it.each([
    [1, '★☆☆'],
    [2, '★★☆'],
    [3, '★★★'],
  ] as const)('renders %s filled stars', async (stars, expected) => {
    const mounted = await renderStars(stars);

    try {
      const root = findByTestID(mounted.container, 'stars');
      expect(textOf(root)).toBe(expected);

      const texts = findNodes(root, (node) => node.type === 'Text');
      expect(texts).toHaveLength(3);
      expect(texts.map((node) => styleOf(node).color)).toEqual([
        stars >= 1 ? twilightColors.warning : twilightColors.textTertiary,
        stars >= 2 ? twilightColors.warning : twilightColors.textTertiary,
        stars >= 3 ? twilightColors.warning : twilightColors.textTertiary,
      ]);
    } finally {
      mounted.unmount();
    }
  });

  it('exposes an accessible rating label', async () => {
    const mounted = await renderStars(2);

    try {
      const root = findByTestID(mounted.container, 'stars');
      expect(root.props.accessible).toBe(true);
      expect(root.props.accessibilityRole).toBe('text');
      expect(root.props.accessibilityLabel).toBe('2 / 3 stars');
    } finally {
      mounted.unmount();
    }
  });

  it('scales every star with the requested size', async () => {
    const mounted = await renderStars(3, 30);

    try {
      const texts = findNodes(
        findByTestID(mounted.container, 'stars'),
        (node) => node.type === 'Text',
      );
      expect(texts.map((node) => styleOf(node).fontSize)).toEqual([30, 30, 30]);
    } finally {
      mounted.unmount();
    }
  });
});
