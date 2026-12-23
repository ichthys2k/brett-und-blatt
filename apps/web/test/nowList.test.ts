import type { OpenRoomListing, SeekNoteView } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { cityPeople, nowEntries } from '../src/console/openRooms';

const room = (code: string, extra: Partial<OpenRoomListing> = {}) => ({ code, updatedAt: 1, ...extra }) as OpenRoomListing;
const note = (id: string, extra: Partial<SeekNoteView> = {}) => ({ id, ...extra }) as SeekNoteView;
const keys = (rooms: OpenRoomListing[], notes: SeekNoteView[]) => nowEntries(rooms, notes).map((e) => (e.kind === 'table' ? e.room.code : e.note.id));

describe('Gemeinsame Liste „Jetzt“', () => {
  it('offene Tische, dann Gesuche, dann laufende Tische', () => {
    expect(keys([room('läuft', { running: true }), room('offen')], [note('gesuch')])).toEqual(['offen', 'gesuch', 'läuft']);
  });

  it('ein Tisch mit Gesuch steht nur einmal da', () => {
    expect(keys([room('A'), room('B')], [note('n', { room: 'A' })])).toEqual(['B', 'n']);
  });

  it('zählt die Leute der Stadt über alle Instanzen', () => {
    expect(cityPeople(null)).toBe(0);
    expect(cityPeople({ instances: [{ code: 'a', number: 1, count: 3, capacity: 9 }, { code: 'b', number: 2, count: 2, capacity: 9 }] })).toBe(5);
  });
});
