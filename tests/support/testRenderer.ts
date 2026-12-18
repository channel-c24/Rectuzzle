import { act, type ReactElement } from 'react';
import { StyleSheet, type TextStyle, type ViewStyle, type StyleProp } from 'react-native';

/**
 * Thin helpers over `test-renderer` (shipped with `jest-expo`) so component
 * tests can inspect resolved React Native styles and drive the pressability
 * handlers without pulling in a new test library.
 */
export interface RendererNode {
  readonly type: string | undefined;
  readonly props: Record<string, unknown>;
  readonly children: readonly RendererChild[];
}

type RendererChild = RendererNode | string;

interface TestRendererRoot {
  readonly render: (element: ReactElement) => void;
  readonly container: RendererNode;
  readonly unmount: () => void;
}

const { createRoot } = require('test-renderer') as {
  createRoot: () => TestRendererRoot;
};

export interface MountedTree {
  readonly container: RendererNode;
  readonly unmount: () => void;
}

export async function renderTree(element: ReactElement): Promise<MountedTree> {
  const root = createRoot();

  await act(async () => {
    root.render(element);
  });

  return {
    container: root.container,
    unmount: () => {
      act(() => {
        root.unmount();
      });
    },
  };
}

function isNode(child: RendererChild): child is RendererNode {
  return typeof child !== 'string';
}

export function findNode(
  node: RendererNode,
  predicate: (candidate: RendererNode) => boolean,
): RendererNode | null {
  if (predicate(node)) {
    return node;
  }

  for (const child of node.children) {
    if (!isNode(child)) {
      continue;
    }

    const found = findNode(child, predicate);
    if (found !== null) {
      return found;
    }
  }

  return null;
}

export function findNodes(
  node: RendererNode,
  predicate: (candidate: RendererNode) => boolean,
): RendererNode[] {
  const matches: RendererNode[] = [];

  if (predicate(node)) {
    matches.push(node);
  }

  for (const child of node.children) {
    if (!isNode(child)) {
      continue;
    }

    matches.push(...findNodes(child, predicate));
  }

  return matches;
}

export function findByTestID(node: RendererNode, testID: string): RendererNode {
  const found = findNode(node, (candidate) => candidate.props.testID === testID);
  if (found === null) {
    throw new Error(`Expected a node with testID "${testID}".`);
  }
  return found;
}

export function styleOf(node: RendererNode): ViewStyle & TextStyle {
  return (StyleSheet.flatten(node.props.style as StyleProp<ViewStyle>) ?? {}) as ViewStyle &
    TextStyle;
}

export function textOf(node: RendererNode): string {
  return node.children
    .map((child) => (isNode(child) ? textOf(child) : child))
    .join('');
}

export function textsIn(node: RendererNode): string[] {
  return findNodes(node, (candidate) => candidate.type === 'Text').map((candidate) =>
    textOf(candidate),
  );
}

function pressEvent() {
  return { nativeEvent: {}, persist: () => undefined };
}

/** Invokes the same onClick handler Pressable exposes in React Native. */
export async function press(node: RendererNode): Promise<void> {
  const onClick = node.props.onClick;
  if (typeof onClick !== 'function') {
    throw new Error('Expected a pressable node with an onClick handler.');
  }

  await act(async () => {
    onClick(pressEvent());
  });
}

/** Puts a Pressable into its pressed state so pressed styles can be asserted. */
export async function pressIn(node: RendererNode): Promise<void> {
  const onResponderGrant = node.props.onResponderGrant;
  if (typeof onResponderGrant !== 'function') {
    throw new Error('Expected a pressable node with an onResponderGrant handler.');
  }

  await act(async () => {
    onResponderGrant(pressEvent());
  });
}

/**
 * Lets a Restart's board-clear animation run to its end, so the board has
 * really reset. Works with real timers and with Jest's modern fake timers.
 */
export async function finishBoardClear(): Promise<void> {
  const fake = 'clock' in setTimeout;
  await act(async () => {
    if (fake) {
      jest.advanceTimersByTime(500);
    } else {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  });
}
