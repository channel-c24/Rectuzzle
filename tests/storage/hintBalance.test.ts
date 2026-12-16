import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  HINT_BALANCE_KEY,
  createHintWallet,
  parseHintBalance,
  serializeHintBalance,
} from '../../src/storage/hintBalance';

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: async (key) => data[key] ?? null,
    setItem: async (key, value) => {
      data[key] = value;
    },
    removeItem: async (key) => {
      delete data[key];
    },
  };
}

async function settle() {
  for (let i = 0; i < 10; i += 1) {
    await Promise.resolve();
  }
}

describe('hint balance', () => {
  it('parses saved counts and ignores bad data', () => {
    expect(parseHintBalance(null)).toBe(0);
    expect(parseHintBalance('nope')).toBe(0);
    expect(parseHintBalance(JSON.stringify({ version: 1, hints: -2 }))).toBe(0);
    expect(parseHintBalance(serializeHintBalance(5))).toBe(5);
  });

  it('loads, earns and spends hints and saves each change', async () => {
    const storage = memoryStorage({ [HINT_BALANCE_KEY]: serializeHintBalance(1) });
    const wallet = createHintWallet(storage);
    expect(wallet.isLoaded()).toBe(false);
    await expect(wallet.load()).resolves.toBe(1);

    wallet.add(3);
    expect(wallet.get()).toBe(4);
    expect(wallet.spend()).toBe(true);
    await settle();
    expect(parseHintBalance(storage.data[HINT_BALANCE_KEY] ?? null)).toBe(3);
  });

  it('refuses to spend with no hints left', async () => {
    const wallet = createHintWallet(memoryStorage());
    await wallet.load();
    expect(wallet.spend()).toBe(false);
    expect(wallet.get()).toBe(0);
  });

  it('keeps hints earned before the saved count finished loading', async () => {
    const storage = memoryStorage({ [HINT_BALANCE_KEY]: serializeHintBalance(2) });
    const wallet = createHintWallet(storage);
    wallet.add(3);
    await wallet.load();
    expect(wallet.get()).toBe(5);
    await settle();
    expect(parseHintBalance(storage.data[HINT_BALANCE_KEY] ?? null)).toBe(5);
  });

  it('tells subscribers about changes', async () => {
    const wallet = createHintWallet(memoryStorage());
    const listener = jest.fn();
    const unsubscribe = wallet.subscribe(listener);
    await wallet.load();
    wallet.add(3);
    unsubscribe();
    wallet.spend();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
