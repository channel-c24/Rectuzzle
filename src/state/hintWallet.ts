import { useEffect, useSyncExternalStore } from 'react';

import type { KeyValueStorage } from '../storage/keyValue';
import { createHintWallet, type HintWallet } from '../storage/hintBalance';

const wallets = new WeakMap<KeyValueStorage, HintWallet>();

/** One shared hint wallet per storage, so every level sees the same count. */
export function hintWalletFor(storage: KeyValueStorage): HintWallet {
  let wallet = wallets.get(storage);
  if (wallet === undefined) {
    wallet = createHintWallet(storage);
    wallets.set(storage, wallet);
  }
  return wallet;
}

const NO_COUNT = () => null;
const NO_SUBSCRIPTION = () => () => {};

/**
 * Current hint count of a wallet, or `null` until the saved count is read
 * (or when there is no wallet). Loads the saved count on first use.
 */
export function useHintCount(wallet: HintWallet | null): number | null {
  useEffect(() => {
    if (wallet !== null && !wallet.isLoaded()) {
      void wallet.load();
    }
  }, [wallet]);
  const snapshot =
    wallet === null ? NO_COUNT : () => (wallet.isLoaded() ? wallet.get() : null);
  return useSyncExternalStore(wallet?.subscribe ?? NO_SUBSCRIPTION, snapshot, snapshot);
}
