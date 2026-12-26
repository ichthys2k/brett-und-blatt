import { describe, expect, it } from 'vitest';
import { ARENA, arenaGame, type ArenaOptions } from '../src/rules';

/*
 * Festgehaltene Bot-Runden auf dem Marktplatz: Aufgenommen vor dem Umbau auf Karten als Daten. Ändert sich hier ein Wert,
 * spielt sich der Marktplatz anders als vorher. Neue Felder für andere Karten zählen nicht mit.
 * 25.12.2026 neu aufgenommen: Seit es zwölf Figuren gibt, wählen die Bots andere (mit den ersten sechs: gleiche Ergebnisse auf den Takt).
 * Noch einmal mit sechzehn Figuren (vorher geprüft: Mit den zwölf alten im Topf sind alle Werte unverändert).
 * Und mit einundzwanzig Figuren (vorher geprüft: Mit den sechzehn alten im Topf sind alle Werte unverändert).
 * Und mit sechsundzwanzig Figuren (vorher geprüft: Mit den einundzwanzig alten im Topf sind alle Werte unverändert).
 * Danach am 26.12.2026 neu aufgenommen, weil die Werte vieler Figuren nachgestellt wurden.
 */

const NEW_KEYS = new Set(['map', 'ball', 'goal']);
const json = (v: unknown): string => JSON.stringify(v, (k, x: unknown) => (NEW_KEYS.has(k) ? undefined : x));

/** FNV-1a über den Text. */
function mix(h: number, text: string): number {
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function record(options: ArenaOptions, seed: string): string {
  const s = arenaGame.create(options, [{ id: 'ich', name: 'Ich', team: 1, pick: 'ente' }], seed);
  // Der Mensch geht, damit alle sechs von Bots gespielt werden; die Sicht bleibt zum Prüfen dieselbe.
  arenaGame.setRoster(s, []);
  let h = 2166136261;
  for (let i = 1; i <= options.minutes * 60 * 20 + 20; i += 1) {
    arenaGame.tick(s, 1 / 20);
    if (i % 100 === 0) h = mix(mix(h, json(s)), json(arenaGame.frame(s, '', i % 300 === 0 ? 3 : 1)));
  }
  return `${h.toString(16)} ${s.over?.winner}:${s.over?.why} ${s.tick}`;
}

describe('Marktplatz spielt wie festgehalten', () => {
  it('Grundkarte', () => {
    const h = mix(2166136261, json([Array.from(ARENA.blocked), Array.from(ARENA.brush), Array.from(ARENA.floor), Array.from(ARENA.water), ARENA.scenery]));
    expect(h.toString(16)).toMatchInlineSnapshot(`"ce8060bd"`);
  });

  it('Bot-Runden', { timeout: 120_000 }, () => {
    expect([
      record({ minutes: 5, bots: 'leicht' }, 'gold-1'),
      record({ minutes: 8, bots: 'mittel' }, 'gold-2'),
      record({ minutes: 8, bots: 'schwer' }, 'gold-3'),
      record({ minutes: 12, bots: 'schwer' }, 'gold-4'),
    ]).toMatchInlineSnapshot(`
      [
        "dfc5b4c5 1:fahnen 6000",
        "1dbade06 2:teamfahne 9599",
        "45999ad4 1:teamfahne 8362",
        "233c4791 2:teamfahne 14047",
      ]
    `);
  });
});
