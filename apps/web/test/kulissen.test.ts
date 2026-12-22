/**
 * Kulissen für alle Spiele (#1498): Jedes Spiel mit `tisch.ts` bekommt aus seiner ersten Tischbeschreibung
 * eine Tischart; die Zuordnung wählt daraus die Kulisse. Erwartete Tischarten der bekannten Spiele stehen
 * unten, damit eine Änderung an `tableKindOf` nicht unbemerkt Spiele in eine andere Kulisse schiebt.
 */
import { resolveOptions, type AnyGameModule, type TableOf } from '@brett-und-blatt/engine';
import { BACKDROP_SAMPLE_GAMES, TABLE_KINDS, backdropFor, marketSpread, tableFootprint, tableKindOf, type TableKind } from '@brett-und-blatt/tisch3d';
import { describe, expect, it } from 'vitest';

const modules = import.meta.glob<Record<string, unknown>>('../../../packages/games/*/src/index.ts', { eager: true });
const tables = import.meta.glob<{ table: TableOf }>('../../../packages/games/*/src/tisch.ts', { eager: true });

const EXPECTED: Record<string, TableKind> = {
  checkers: 'brett', chess: 'brett', reversi: 'brett', go: 'brett', gomoku: 'brett', mill: 'brett', 'tic-tac-toe': 'brett',
  'ultimate-tic-tac-toe': 'brett', 'dragon-towers': 'brett', 'mole-tunnels': 'brett', 'four-player-chess': 'brett', 'turnip-patch': 'brett',
  'chinese-checkers': 'stern', 'six-player-chess': 'stern', 'four-in-a-row': 'gestell', ludo: 'wuerfel', maexle: 'wuerfel', kniffel: 'wuerfel',
  scrabble: 'lege', dominoes: 'lege', grafschaft: 'lege', 'color-and-shape': 'lege', 'monastery-garden': 'lege',
  battleship: 'plaetze', 'low-flight': 'plaetze', 'mau-mau': 'karten', uno: 'karten', skat: 'karten', poker: 'karten',
  'fruit-bell': 'karten', drachenspiel: 'kampf', 'bible-quiz': 'ohne', 'word-salad': 'ohne',
};

async function firstSpec(id: string) {
  const mod = Object.values(modules[`../../../packages/games/${id}/src/index.ts`] ?? {}).find((x) => typeof (x as AnyGameModule)?.setup === 'function') as AnyGameModule;
  const options = resolveOptions(mod, {});
  if (mod.prepare) await mod.prepare({ serverUrl: null, baseUrl: '/' });
  const state = mod.setup(mod.info.players.min, options, 'kulisse');
  const actor = (mod.currentPlayers(state).find((a) => a !== 'system') ?? 0) as number;
  return tables[`../../../packages/games/${id}/src/tisch.ts`]!.table(mod.playerView(state, actor), mod.legalMoves(state, actor), actor);
}

const ids = Object.keys(tables).map((p) => p.split('/games/')[1]!.split('/')[0]!);

describe('Kulissen für alle Spiele', () => {
  it.each(ids)('%s: Tischart und Kulisse', async (id) => {
    const spec = await firstSpec(id);
    const kind = tableKindOf(spec);
    if (EXPECTED[id]) expect(kind).toBe(EXPECTED[id]);
    const footprint = tableFootprint(spec);
    const pick = backdropFor({ gameId: id, kind, footprint });
    expect(pick.backdrop.kinds).toContain(kind);
  });

  it('Dame und Schach behalten den Marktplatz in alter Größe, beide mit Ablagen', async () => {
    for (const id of ['checkers', 'chess']) {
      const spec = await firstSpec(id);
      const footprint = tableFootprint(spec);
      const pick = backdropFor({ gameId: id, kind: tableKindOf(spec), footprint });
      expect(pick.backdrop.id).toBe('marktplatz');
      expect(marketSpread(footprint)).toBe(1);
      expect(pick.options.ablagen).toBe(true);
      // VR: passt auf den Tavernentisch.
      expect(backdropFor({ gameId: id, kind: tableKindOf(spec), footprint, vr: true }).backdrop.id).toBe('marktplatz');
    }
  });

  it('Beispielspiele der Schauseite #/kulissen: für jede Tischart, mit der richtigen Tischart', async () => {
    for (const kind of TABLE_KINDS) {
      expect(BACKDROP_SAMPLE_GAMES[kind].length, kind).toBeGreaterThan(0);
      for (const id of BACKDROP_SAMPLE_GAMES[kind]) {
        expect(ids, id).toContain(id);
        expect(tableKindOf(await firstSpec(id)), id).toBe(kind);
      }
    }
  });
});
