import * as React from 'react';
import { Dimensions } from 'react-native';

import { PUZZLES } from '../../src/data';
import { I18nProvider } from '../../src/i18n';
import { CompletionModal } from '../../src/ui/CompletionModal';
import { EndlessResultScreen } from '../../src/ui/EndlessResultScreen';
import { LevelSelectScreen } from '../../src/ui/LevelSelectScreen';
import { ModeSelectScreen } from '../../src/ui/ModeSelectScreen';
import { PuzzleCompletePopup } from '../../src/ui/PuzzleCompletePopup';
import { GameStatusRow } from '../../src/ui/components/GameStatusRow';
import { StarRating } from '../../src/ui/components/StarRating';
import {
  findByTestID,
  findNode,
  renderTree,
  textsIn,
  type MountedTree,
} from '../support/testRenderer';

function withTurkish(element: React.ReactElement): React.ReactElement {
  return React.createElement(I18nProvider, { language: 'tr', children: element });
}

async function renderTurkish(element: React.ReactElement): Promise<MountedTree> {
  return renderTree(withTurkish(element));
}

describe('Turkish screen rendering', () => {
  it('renders the mode selection in Turkish with translated accessibility copy', async () => {
    const mounted = await renderTurkish(
      React.createElement(ModeSelectScreen, {
        onSelectClassic: () => undefined,
        onSelectEndless: () => undefined,
        onOpenSettings: () => undefined,
      }),
    );

    try {
      const texts = textsIn(mounted.container);
      expect(texts).toEqual(
        expect.arrayContaining([
          'Bir mod seç',
          'Classic',
          'Endless Series',
          'Süresiz',
          'Süreli',
          // The card's call to action is shown without the arrow.
          'Oyna',
        ]),
      );

      expect(
        findByTestID(mounted.container, 'mode-settings-button').props.accessibilityLabel,
      ).toBe('Ayarlar');
      expect(
        findByTestID(mounted.container, 'mode-classic-card').props.accessibilityLabel,
      ).toBe('Classic. 999 bölüm, süresiz.');
      expect(
        findByTestID(mounted.container, 'mode-endless-card').props.accessibilityLabel,
      ).toBe('Endless Series. Süre dolmadan olabildiğince çok bulmaca çöz.');
    } finally {
      mounted.unmount();
    }
  });

  it('renders Level Select progress and per-tile accessibility labels in Turkish', async () => {
    const levels = PUZZLES.slice(0, 6);
    const mounted = await renderTurkish(
      React.createElement(LevelSelectScreen, {
        levels,
        unlockedCount: 3,
        completedIndices: [0],
        bestStarsByPuzzleId: { [levels[0]!.id]: 2 },
        onSelectLevel: () => undefined,
        onBackToModes: () => undefined,
      }),
    );

    try {
      const texts = textsIn(mounted.container);
      expect(texts).toEqual(expect.arrayContaining(['Bölüm Seç', '1 / 6 çözüldü', 'Modlar']));

      expect(
        findByTestID(mounted.container, 'level-tile-1').props.accessibilityLabel,
      ).toBe('Bölüm 1, tamamlandı, en iyi derece 2 / 3 yıldız');
      expect(
        findByTestID(mounted.container, 'level-tile-4').props.accessibilityLabel,
      ).toBe('Bölüm 4, kilitli');
    } finally {
      mounted.unmount();
    }
  });

  it('keeps Turkish copy intact on a narrow phone width', async () => {
    const windowSize = Dimensions.get('window');
    const screenSize = Dimensions.get('screen');
    Dimensions.set({
      window: { ...windowSize, width: 320, height: 568, fontScale: 1, scale: 1 },
      screen: { ...screenSize, width: 320, height: 568, fontScale: 1, scale: 1 },
    });

    const levels = PUZZLES.slice(0, 3);
    const mounted = await renderTurkish(
      React.createElement(LevelSelectScreen, {
        levels,
        unlockedCount: 2,
        completedIndices: [],
        bestStarsByPuzzleId: {},
        onSelectLevel: () => undefined,
        onBackToModes: () => undefined,
      }),
    );

    try {
      const texts = textsIn(mounted.container);
      expect(texts).toEqual(expect.arrayContaining(['Bölüm Seç', '0 / 3 çözüldü', 'Modlar']));
      expect(
        findByTestID(mounted.container, 'level-tile-1').props.accessibilityLabel,
      ).toBe('Bölüm 1, açık');
      expect(findByTestID(mounted.container, 'level-grid-scroller')).toBeTruthy();
    } finally {
      mounted.unmount();
      Dimensions.set({ window: windowSize, screen: screenSize });
    }
  });

  it('renders the completion modal in Turkish', async () => {
    const mounted = await renderTurkish(
      React.createElement(CompletionModal, {
        visible: true,
        hasNextLevel: true,
        onNextLevel: () => undefined,
        onLevels: () => undefined,
      }),
    );

    try {
      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining(['Bölüm Tamamlandı!', 'Sonraki Bölüm', 'Bölümler']),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('renders the Endless result screen in Turkish', async () => {
    const mounted = await renderTurkish(
      React.createElement(EndlessResultScreen, {
        endReason: 'timeout',
        score: 1200,
        completedCount: 7,
        personalBest: null,
        loadStatus: 'ready',
        saveStatus: 'idle',
        isNewBest: false,
        onPlayAgain: () => undefined,
        onExitToModes: () => undefined,
      }),
    );

    try {
      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining([
          'Süre Doldu!',
          'Endless Series',
          'Final puanı',
          'Çözülen bulmaca',
          'Kişisel rekor',
          'Tekrar Oyna',
          'Modlar',
        ]),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('renders the puzzle complete popup in Turkish', async () => {
    const mounted = await renderTurkish(
      React.createElement(PuzzleCompletePopup, {
        puzzleNumber: 2,
        scoreBreakdown: {
          basePoints: 100,
          speedBonus: 20,
          removalCount: 1,
          removalPenalty: 10,
          total: 110,
        },
        runScore: 530,
        completedCount: 3,
        personalBest: null,
        loadStatus: 'ready',
        onNext: () => undefined,
        onHome: () => undefined,
      }),
    );

    try {
      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining([
          'Bulmaca 2 Tamamlandı!',
          'Temel puan',
          'Hız bonusu',
          'Kaldırmalar',
          'Kaldırma cezası',
          'Bulmaca Puanı',
          'Toplam Tur Puanı',
          'Çözülen Bulmacalar',
          'Kişisel Rekor',
          'Sonraki',
          'Ana Sayfa',
        ]),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('renders the shared HUD and star labels in Turkish', async () => {
    const mounted = await renderTurkish(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(GameStatusRow, {
          placedCount: 3,
          message: 'Yerleştirildi.',
          tone: 'info',
          width: 320,
          testID: 'tr-status',
        }),
        React.createElement(StarRating, { stars: 2, testID: 'tr-stars' }),
      ),
    );

    try {
      expect(textsIn(mounted.container)).toEqual(
        expect.arrayContaining(['3 yerleştirildi', 'Yerleştirildi.']),
      );
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'tr-stars')?.props
          .accessibilityLabel,
      ).toBe('2 / 3 yıldız');
    } finally {
      mounted.unmount();
    }
  });
});
