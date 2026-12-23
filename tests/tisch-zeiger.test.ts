/**
 * Zeiger am Spieltisch (`tableFocus`): Über alle Spiele mit Tischbeschreibung muss dieselbe Angabe bei jedem Platz
 * dasselbe Feld meinen. Zeichnet ein Spiel eine Zone je Platz anders, braucht sie `shared` (`table/focus.ts`).
 */
import { focusOf, spotOfFocus, type GameModule, type TableOf, type TableSpec } from '../packages/engine/src';
import { describe, expect, it } from 'vitest';

const games = import.meta.glob<Record<string, unknown>>('../packages/games/*/src/index.ts');
const tables = import.meta.glob<{ table: TableOf }>('../packages/games/*/src/tisch.ts');
const idOf = (path: string) => path.split('/')[3]!;

/** Hier sieht ein Platz am selben Ding mehr als die anderen (verborgene Rolle), die Stelle ist dieselbe. */
const SECRET_LABELS = new Set(['whisper-wood']);

describe('Zeiger am Spieltisch', () => {
  for (const [path, load] of Object.entries(tables)) {
    const id = idOf(path);
    it(`${id}: gleiche Angabe, gleiches Feld`, async () => {
      const module = Object.values(await games[path.replace('tisch.ts', 'index.ts')]!()).find((v) => (v as GameModule<unknown, unknown, unknown> | undefined)?.setup) as GameModule<unknown, unknown, unknown>;
      const { table } = await load();
      const options = Object.fromEntries((module.options ?? []).map((o) => [o.id, o.default]));
      await module.prepare?.({ serverUrl: '', baseUrl: '/' });
      const players = module.info.players.max;
      let state = module.setup(players, options, 'zeiger');
      for (let n = 0; n < 30 && !module.result(state); n++) {
        const current = module.currentPlayers(state);
        const specs: TableSpec[] = [null, ...Array.from({ length: players }, (_, i) => i)].map((seat) => table(module.playerView(state, seat ?? 'spectator'), seat !== null && current.includes(seat) ? module.legalMoves(state, seat) : [], seat));
        const places = new Map<string, string>();
        const contents = new Map<string, string>();
        specs.forEach((spec, viewer) => {
          const here = new Map<string, string[]>();
          const labels = new Map<string, string>();
          for (const object of spec.objects) {
            const focus = focusOf(spec, object.spot);
            if (!focus || focus.at === null) continue;
            expect(spotOfFocus(spec, focus)).toEqual(object.spot);
            const key = `${focus.zone}:${focus.at}`;
            // Dasselbe Ding liegt für alle an derselben gemeinsamen Stelle …
            const seen = places.get(object.id);
            // (Schiffe versenken vergibt „von-mir-0“ je Blickrichtung an verschiedene Schüsse; das prüft der Vergleich unten.)
            if (seen && !/^(von-mir|auf-mich)-/.test(object.id)) expect(`${object.id}@${key}`).toBe(`${object.id}@${seen}`);
            else places.set(object.id, key);
            here.set(key, [...(here.get(key) ?? []), object.id]);
            labels.set(object.id, 'label' in object && !SECRET_LABELS.has(id) ? String(object.label) : '');
          }
          // … und an derselben Stelle liegt für alle dasselbe.
          for (const [key, ids] of here) {
            // Schiffe versenken: denselben Schuss benennt jede Seite anders, und die Flotte sieht nur, wem sie gehört.
            const list = ids.filter((i) => !/^(schiff|versenkt)-/.test(i)).map((i) => `${i.replace(/^(von-mir|auf-mich)-/, 'schuss-')}=${labels.get(i)}`).sort().join(' ');
            if (!list) continue;
            const seen = contents.get(key);
            if (seen) expect(`Platz ${viewer} ${key} ${list}`).toBe(`Platz ${viewer} ${key} ${seen}`);
            else contents.set(key, list);
          }
        });
        if (current.length === 0) break;
        const moves = module.legalMoves(state, current[0]!);
        if (moves.length === 0) break;
        const next = module.applyMove(state, current[0]!, moves[n % moves.length]) as unknown as { state?: unknown };
        state = next.state ?? next;
      }
    });
  }
});
