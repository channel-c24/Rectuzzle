import { useEffect, useRef } from 'react';

/**
 * Manual Jest mock for `expo-audio`.
 *
 * `jest-expo`'s native-module mock exposes only the module functions, not the
 * `AudioPlayer`/`AudioRecorder` classes that `expo-audio` patches at import
 * time. Importing the real module in Jest therefore crashes before a test can
 * run. This mock provides just the surface the sound-effects layer uses and
 * exposes deterministic players for assertions.
 */
export interface MockAudioPlayer {
  readonly source: unknown;
  volume: number;
  playing: boolean;
  readonly play: jest.Mock<void, []>;
  readonly pause: jest.Mock<void, []>;
  readonly seekTo: jest.Mock<Promise<void>, [number]>;
  readonly remove: jest.Mock<void, []>;
}

function createMockPlayer(source: unknown): MockAudioPlayer {
  const player: MockAudioPlayer = {
    source,
    volume: 1,
    playing: false,
    play: jest.fn(() => {
      player.playing = true;
    }),
    pause: jest.fn(() => {
      player.playing = false;
    }),
    seekTo: jest.fn((_seconds: number) => Promise.resolve()),
    remove: jest.fn(() => {
      player.playing = false;
    }),
  };

  return player;
}

const players: MockAudioPlayer[] = [];
const setAudioModeAsync = jest.fn(() => Promise.resolve());

export const __audioMock = {
  players,
  setAudioModeAsync,
  reset(): void {
    players.length = 0;
    setAudioModeAsync.mockClear();
  },
};

export function useAudioPlayer(source?: unknown): MockAudioPlayer {
  const playerRef = useRef<MockAudioPlayer | null>(null);

  if (playerRef.current === null) {
    playerRef.current = createMockPlayer(source ?? null);
    players.push(playerRef.current);
  }

  const player = playerRef.current;

  useEffect(
    () => () => {
      player.remove();
    },
    [player],
  );

  return player;
}

export function createAudioPlayer(source?: unknown): MockAudioPlayer {
  const player = createMockPlayer(source ?? null);
  players.push(player);
  return player;
}

export { setAudioModeAsync };
