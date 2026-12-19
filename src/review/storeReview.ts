import * as StoreReview from "expo-store-review";

/**
 * Asks the system for its own rating window (StoreKit on iOS, In-App Review
 * on Android). The system decides whether it really appears. Does nothing
 * where no rating window exists (web) and never throws.
 */
export async function requestStoreReview(): Promise<void> {
  try {
    if (await StoreReview.isAvailableAsync()) {
      await StoreReview.requestReview();
    }
  } catch {
    // A rating window that cannot open is not worth bothering the player.
  }
}
