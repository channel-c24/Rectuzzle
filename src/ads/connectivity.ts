/**
 * A quick "is the internet really there?" check, used only before granting a
 * ▶ reward without an ad. It asks Apple's own connection-check page (the one
 * iOS itself uses to detect Wi-Fi sign-in pages); nothing about the player is
 * sent. Any failure or a slow answer counts as offline, so a player who turns
 * the internet off never gets a free reward.
 */
export const CONNECTIVITY_CHECK_URL = 'https://captive.apple.com/hotspot-detect.html';
export const CONNECTIVITY_TIMEOUT_MS = 4_000;

export type FetchLike = (
  url: string,
  init: { method: string; cache: 'no-store'; signal: AbortSignal },
) => Promise<{ ok: boolean }>;

export async function hasInternetConnection(
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = CONNECTIVITY_TIMEOUT_MS,
): Promise<boolean> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(false);
    }, timeoutMs);
  });
  try {
    const request = fetchImpl(CONNECTIVITY_CHECK_URL, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    }).then(
      (response) => response.ok,
      () => false,
    );
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
