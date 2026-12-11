const mockGetItem = jest.fn();
const mockSetItem = jest.fn();
const mockRemoveItem = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: (key: string) => mockGetItem(key),
    setItem: (key: string, value: string) => mockSetItem(key, value),
    removeItem: (key: string) => mockRemoveItem(key),
  },
}));

import { asyncStorageAdapter } from '../../src/storage/asyncStorageAdapter';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('asyncStorageAdapter', () => {
  it('delegates reads, writes, and removals to AsyncStorage', async () => {
    mockGetItem.mockResolvedValueOnce('stored');
    mockSetItem.mockResolvedValueOnce(undefined);
    mockRemoveItem.mockResolvedValueOnce(undefined);

    await expect(asyncStorageAdapter.getItem('key')).resolves.toBe('stored');
    await expect(asyncStorageAdapter.setItem('key', 'value')).resolves.toBeUndefined();
    await expect(asyncStorageAdapter.removeItem('key')).resolves.toBeUndefined();

    expect(mockGetItem).toHaveBeenCalledWith('key');
    expect(mockSetItem).toHaveBeenCalledWith('key', 'value');
    expect(mockRemoveItem).toHaveBeenCalledWith('key');
  });

  it('propagates storage failures', async () => {
    mockGetItem.mockRejectedValueOnce(new Error('read failed'));
    await expect(asyncStorageAdapter.getItem('key')).rejects.toThrow('read failed');

    mockSetItem.mockRejectedValueOnce(new Error('write failed'));
    await expect(asyncStorageAdapter.setItem('key', 'value')).rejects.toThrow('write failed');

    mockRemoveItem.mockRejectedValueOnce(new Error('remove failed'));
    await expect(asyncStorageAdapter.removeItem('key')).rejects.toThrow('remove failed');
  });
});
