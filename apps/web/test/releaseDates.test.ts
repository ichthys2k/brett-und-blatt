import { describe, expect, it, vi } from 'vitest';
import type { GameInfo } from '@brett-und-blatt/engine';
import { libraryGames, parseFilter, releaseDate, releaseDateText, sortByRelease } from '../src/lib/gameCatalog';
import releaseDates from '../src/lib/releaseDates.json';
// Stand nach der Freischaltung der eigenen Fabrik (`lib/fabrikStart.ts`), deren Zeitpunkt schon eingetragen ist.
vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-03T23:00:00'));
});
import { DIRECT_GAMES } from '../src/lib/directGames';
import { games } from '../src/lib/registry';
import { publishedWorlds } from '../src/lib/worlds';

const info = (id: string, name = id): GameInfo => ({ id, name, players: { min: 1, max: 4 } }) as GameInfo;

describe('Neueste Spiele (Erscheinungsdatum)', () => {
  it('jedes angebotene Spiel und jede freigegebene Welt hat ein Erscheinungsdatum', () => {
    const missing = [
      ...games.filter((g) => !releaseDate(g.id)).map((g) => g.id),
      ...publishedWorlds.filter((w) => !releaseDate(w.id)).map((w) => w.id),
      ...DIRECT_GAMES.filter((g) => !releaseDate(g.id)).map((g) => g.id),
    ];
    expect(missing, 'Eintrag in apps/web/src/lib/releaseDates.json fehlt (Zeitpunkt, an dem das Spiel ohne draft auf main kam)').toEqual([]);
  });

  it('keine Daten für Spiele oder Welten, die es nicht (mehr) gibt, und nur gültige Zeitpunkte', () => {
    const ids = new Set([...games.map((g) => g.id), ...publishedWorlds.map((w) => w.id), ...DIRECT_GAMES.map((g) => g.id)]);
    for (const [id, iso] of Object.entries(releaseDates)) {
      expect(ids.has(id), id).toBe(true);
      expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    }
  });

  it('sortiert das neueste zuerst, ohne Datum ganz vorn, Gleichstand nach Name', () => {
    const dates = { a: '2026-10-01T00:00:00Z', b: '2026-11-01T00:00:00Z', c: '2026-11-01T00:00:00Z' };
    const list = sortByRelease([info('a'), info('c', 'Cäsar'), info('b', 'Bär'), info('x')], dates).map((g) => g.id);
    expect(list).toEqual(['x', 'b', 'c', 'a']);
  });

  it('Bibliothek: Filter newest ohne Lieblingsspiele vorweg, Spielerzahl wirkt', () => {
    const list = libraryGames({ all: games, favorites: ['tic-tac-toe'], filter: 'newest', players: null, query: '' });
    expect(list).toHaveLength(games.length);
    const dates = list.map((g) => releaseDate(g.id) ?? '');
    expect([...dates].sort().reverse()).toEqual(dates);
    const eight = libraryGames({ all: games, favorites: [], filter: 'newest', players: 8, query: '' });
    expect(eight.every((g) => g.players.min <= 8 && 8 <= g.players.max)).toBe(true);
  });

  it('Adresse und Datumstext', () => {
    expect(parseFilter('newest')).toBe('newest');
    expect(parseFilter('neu')).toBe('newest');
    expect(releaseDateText('tic-tac-toe')).toBe('25.10.2026');
    expect(releaseDateText('gibt-es-nicht')).toBeUndefined();
  });
});
