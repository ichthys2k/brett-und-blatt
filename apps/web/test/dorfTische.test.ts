import type { OpenRoomListing } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { boardEntries, pickOpenRoom, pickRunningRoom, tableStatus } from '../src/lib/dorfTische';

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
