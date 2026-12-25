import { describe, expect, it } from 'vitest';
import { namesFromRoom } from '../src/light/game';

describe('Namen in der Aufstellung', () => {
  it('nimmt die Namen aus dem Raum, nicht aus der Nachricht der Leitung', () => {
    const roster = [
      { id: 'a', name: 'irgendwas', team: 1 },
      { id: 'weg', name: 'beliebiger Text', team: 2 },
    ];
    expect(namesFromRoom(roster, [{ id: 'a', name: 'Mia' }])).toEqual([
      { id: 'a', name: 'Mia', team: 1 },
      { id: 'weg', name: 'Gast', team: 2 },
    ]);
  });
});
