import type { OpenRoomListing } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { boardEntries, pickOpenRoom, pickRunningRoom, pickTableRoom, roomsAtTable, tableStatus } from '../src/lib/dorfTische';

let n = 0;
function room(over: Partial<OpenRoomListing>): OpenRoomListing {
  n += 1;
  return { code: `R${n}`, gameId: 'chess', gameName: 'Schach', gameEmoji: '♟', hostName: 'Fuchs 1', hostAvatar: '🦊', totalSeats: 2, filledSeats: 1, createdAt: n, updatedAt: n, ...over };
}

describe('Dorftische als Räume (D2 #1896)', () => {
  it('wählt die vollste offene Runde des Spiels, nie eine laufende, volle oder fremde', () => {
    const a = room({ filledSeats: 1, totalSeats: 4, gameId: 'skat' });
    const b = room({ filledSeats: 3, totalSeats: 4, gameId: 'skat' });
    const full = room({ filledSeats: 4, totalSeats: 4, gameId: 'skat' });
    const running = room({ filledSeats: 3, totalSeats: 4, gameId: 'skat', running: true });
    const other = room({ gameId: 'uno' });
    expect(pickOpenRoom([a, b, full, running, other], 'skat')?.code).toBe(b.code);
    expect(pickOpenRoom([full, running, other], 'skat')).toBeNull();
    expect(pickRunningRoom([a, running], 'skat')?.code).toBe(running.code);
  });

  it('übergeht Turniere und 3D-Runden', () => {
    expect(pickOpenRoom([room({ tournament: true }), room({ hub: 'dorf' })], 'chess')).toBeNull();
  });

  it('beschreibt den Tisch: frei, wartend, laufend', () => {
    expect(tableStatus(null, 'chess', 2, 2)).toMatchObject({ action: 'new', text: 'Frei, 2 Plätze' });
    expect(tableStatus([], 'skat', 3, 4)).toMatchObject({ action: 'new', text: 'Frei, 3 bis 4 Plätze' });
    const open = room({});
    expect(tableStatus([open], 'chess')).toMatchObject({ action: 'join', code: open.code, text: '1 von 2 Plätzen belegt, ein Platz frei' });
    const run = room({ running: true, filledSeats: 2 });
    expect(tableStatus([run], 'chess')).toMatchObject({ action: 'watch', code: run.code });
  });

  it('ordnet Runden genau ihrem Tisch zu', () => {
    const at = { stadt: 2, ort: 'tisch-brett-1' };
    const elsewhere = room({ table: { stadt: 3, ort: 'tisch-brett-1' } });
    const neighbour = room({ table: { stadt: 2, ort: 'tisch-brett-2' } });
    const loose = room({});
    const running = room({ table: at, running: true, filledSeats: 2 });
    const thin = room({ table: at, filledSeats: 1, totalSeats: 4 });
    const fuller = room({ table: at, filledSeats: 2, totalSeats: 4 });
    const all = [elsewhere, neighbour, loose, running, thin, fuller];
    expect(roomsAtTable(all, at).map((r) => r.code)).toEqual([running.code, thin.code, fuller.code]);
    expect(pickTableRoom(all, at)?.code).toBe(fuller.code);
    expect(pickTableRoom([running, elsewhere], at)?.code).toBe(running.code);
    expect(pickTableRoom([elsewhere, neighbour, loose], at)).toBeNull();
    expect(tableStatus(all, 'chess', 2, 2, at)).toMatchObject({ action: 'join', code: fuller.code });
    expect(tableStatus([elsewhere, loose], 'chess', 2, 2, at)).toMatchObject({ action: 'new', code: null });
    expect(tableStatus([running, loose], 'chess', 2, 2, at)).toMatchObject({ action: 'watch', code: running.code });
    // Ohne Tisch (Dorf) zählt weiter jede Runde des Spiels.
    expect(tableStatus([elsewhere], 'chess')).toMatchObject({ action: 'join', code: elsewhere.code });
  });

  it('listet das Schwarze Brett: wartende vor laufenden, nur Tischspiele, begrenzt', () => {
    const waiting = room({ filledSeats: 1 });
    const running = room({ running: true, filledSeats: 2 });
    const freitext = room({ gameId: 'word-salad', filledSeats: 1 });
    const turnier = room({ tournament: true });
    const entries = boardEntries([running, freitext, turnier, waiting]);
    expect(entries.map((e) => e.code)).toEqual([waiting.code, running.code]);
    expect(boardEntries(Array.from({ length: 20 }, () => room({})), 5).length).toBe(5);
  });
});
