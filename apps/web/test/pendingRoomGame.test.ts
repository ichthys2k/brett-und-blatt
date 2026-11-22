import { describe, expect, it } from 'vitest';
import { setPendingRoomGame, takePendingRoomGame } from '../src/lib/pendingRoomGame';

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('vorgemerktes Spiel für einen neuen Raum', () => {
  it('gilt genau einmal für den richtigen Raum', () => {
    const storage = memory();
    setPendingRoomGame('ABC', 'chess', 1000, storage);
    expect(takePendingRoomGame('XYZ', 2000, storage)).toBeNull();
    expect(takePendingRoomGame('ABC', 2000, storage)).toBe('chess');
    expect(takePendingRoomGame('ABC', 3000, storage)).toBeNull();
  });

  it('verfällt nach zehn Minuten', () => {
    const storage = memory();
    setPendingRoomGame('ABC', 'skat', 0, storage);
    expect(takePendingRoomGame('ABC', 10 * 60_000 + 1, storage)).toBeNull();
  });
});
