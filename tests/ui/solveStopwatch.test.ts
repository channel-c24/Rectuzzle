import { createStopwatch } from '../../src/ui/solveStopwatch';

describe('createStopwatch', () => {
  it('counts only running time and resets to zero', () => {
    let now = 1000;
    const watch = createStopwatch(() => now);
    now = 4000;
    expect(watch.elapsedMs()).toBe(3000);
    watch.pause();
    now = 10_000;
    expect(watch.elapsedMs()).toBe(3000);
    watch.resume();
    now = 12_000;
    expect(watch.elapsedMs()).toBe(5000);
    watch.reset();
    now = 13_000;
    expect(watch.elapsedMs()).toBe(1000);
    watch.pause();
    watch.reset();
    now = 20_000;
    expect(watch.elapsedMs()).toBe(0);
  });
});
