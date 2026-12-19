import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  CLASSIC_BEST_TIMES_KEY,
  enqueueClassicBestTimeRecord,
  enqueueClassicBestTimesClear,
  enqueueClassicBestTimesLoad,
  mergeClassicBestTime,
  parseClassicBestTimes,
  serializeClassicBestTimes,
} from '../../src/storage/classicBestTimes';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  async getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  async removeItem(key: string) {
    this.values.delete(key);
  }
}

describe('classic best times', () => {
  it('treats missing or broken data as no times', () => {
    for (const raw of [null, '', '{', 'null', '[]', '{"version":2,"bestMsByPuzzleId":{}}']) {
      expect(parseClassicBestTimes(raw)).toEqual({});
    }
  });

  it('drops single bad entries and keeps the rest', () => {
    const raw = JSON.stringify({
      version: 1,
      bestMsByPuzzleId: { 'c-001': 4200, 'c-002': -1, 'c-003': 'x', 'c-004': 1.5 },
    });
    expect(parseClassicBestTimes(raw)).toEqual({ 'c-001': 4200 });
  });

  it('round-trips through serialize', () => {
    const times = { 'c-002': 9000, 'c-001': 4200 };
    expect(parseClassicBestTimes(serializeClassicBestTimes(times))).toEqual(times);
  });

  it('keeps only the faster time', () => {
    const base = { 'c-001': 5000 };
    expect(mergeClassicBestTime(base, 'c-001', 6000)).toBe(base);
    expect(mergeClassicBestTime(base, 'c-001', 4000.4)).toEqual({ 'c-001': 4000 });
    expect(mergeClassicBestTime(base, 'c-002', 7000)).toEqual({ 'c-001': 5000, 'c-002': 7000 });
    expect(mergeClassicBestTime(base, 'c-002', 0)).toBe(base);
    expect(mergeClassicBestTime(base, 'c-002', Number.NaN)).toBe(base);
  });

  it('records, loads and clears in order', async () => {
    const storage = new MemoryStorage();
    void enqueueClassicBestTimeRecord(storage, 'c-001', 8000);
    void enqueueClassicBestTimeRecord(storage, 'c-001', 3000);
    void enqueueClassicBestTimeRecord(storage, 'c-002', 12000);
    expect(await enqueueClassicBestTimesLoad(storage)).toEqual({ 'c-001': 3000, 'c-002': 12000 });
    await enqueueClassicBestTimesClear(storage);
    expect(storage.values.has(CLASSIC_BEST_TIMES_KEY)).toBe(false);
    expect(await enqueueClassicBestTimesLoad(storage)).toEqual({});
  });
});
