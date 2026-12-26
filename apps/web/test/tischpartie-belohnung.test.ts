import type { SeatConfig } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { rowsFor, saveRows, type RecordInput } from '../src/lib/passRecorder';

const seats: SeatConfig[] = [
  { kind: 'human', name: 'A' },
  { kind: 'human', name: 'B' },
];
const input = (more: Partial<RecordInput>): RecordInput => ({ gameId: 'table-match', sessionId: 's', result: { kind: 'win', winners: [0] }, seats, endedAt: 1000, durationMs: 600_000, moves: 40, ...more });

// Ohne Zeile gibt es kein Partiebuch, keine Backzeit, keinen Pokal, keinen Stempel und keinen Quest-Fortschritt.
describe('Tischpartie bringt keine Belohnungen', () => {
  it('am Gerät, online und im Turnier entsteht keine Zeile', () => {
    for (const more of [{}, { online: { yourSeat: 0, tournament: false } }, { online: { yourSeat: 0, tournament: true } }]) {
      const rows = rowsFor(input(more));
      expect(rows).toEqual([]);
      expect(saveRows(rows, seats)).toBe(false);
    }
  });

  it('andere Spiele zählen wie bisher', () => {
    expect(rowsFor(input({ gameId: 'chess' })).length).toBeGreaterThan(0);
  });
});
