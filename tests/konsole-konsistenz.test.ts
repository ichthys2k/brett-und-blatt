/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { CONSOLE_TABS } from '../apps/web/src/console/consoleTabs';

/*
 * Konformität der Spiele mit der Konsolen-Oberfläche (#1888, N7, Vorhaben #1889).
 * Die Regeln stammen aus dem Styleguide (§5 Tastenregel) und dem Plan „Menüführung der Konsole vereinfachen“:
 *  1. Eigene Tastatur-Kürzel eines Spiels stehen als `GameUi.keys` im Anleitungsfenster („Tastatur“).
 *  2. Kein Spiel benutzt `window.confirm/alert/prompt` (Rückfragen über `askConfirm`).
 *  3. Hauptreiter haben höchstens fünf Unterreiter, jede Unterreiter-Route steht nur einmal.
 * Ausnahmen stehen unten mit Begründung; eine neue Ausnahme braucht Cornelius' Zustimmung.
 */

/** Spiele, deren einziges Tastenkürzel Esc zum Schließen eines eigenen Fensters ist (kein Spielkürzel). */
const ESC_ONLY = new Set(['bingo', 'color-sorter', 'wolves-sheep']);

/** Alle Quelltexte unter `packages/games/<id>/src/ui/` (rekursiv), je Spiel zu einem Text zusammengefasst. */
const files = import.meta.glob<string>('../packages/games/*/src/ui/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' });
const sources = new Map<string, string>();
for (const [file, text] of Object.entries(files)) {
  const id = file.split('/')[3]!;
  sources.set(id, `${sources.get(id) ?? ''}\n${text}`);
}
const games: string[] = [...sources.keys()];
const source = (id: string): string => sources.get(id) ?? '';

describe('Konsolen-Konformität der Spiele (#1888)', () => {
  it('es gibt Spiele zu prüfen', () => {
    expect(games.length).toBeGreaterThan(50);
  });

  it('Spiele mit eigenen Tastatur-Kürzeln melden sie als GameUi.keys', () => {
    const missing = games.filter((id: string) => {
      const text = source(id);
      const listens = /addEventListener\(\s*'key(down|up)'/.test(text);
      const hasKeys = /^\s*keys: \[/m.test(text);
      return listens && !hasKeys && !ESC_ONLY.has(id);
    });
    expect(missing, `Diese Spiele hören auf Tasten, nennen sie aber nicht in gameUi.keys: ${missing.join(', ')}`).toEqual([]);
  });

  it('Spiele auf der Ausnahmeliste hören tatsächlich auf Tasten (sonst von der Liste nehmen)', () => {
    for (const id of ESC_ONLY) expect(/addEventListener\(\s*'key(?:down|up)'/.test(source(id)), id).toBe(true);
  });

  it('kein Spiel benutzt window.confirm, alert oder prompt', () => {
    const offenders = games.filter((id: string) => /\b(?:window\.)?(?:confirm|alert|prompt)\(/.test(source(id).replace(/askConfirm\(|askAlert\(|askText\(/g, '')));
    expect(offenders).toEqual([]);
  });

  it('Hauptreiter haben höchstens fünf Unterreiter, jede Route steht nur einmal', () => {
    const seen = new Set<string>();
    for (const tab of CONSOLE_TABS) {
      expect(tab.sub.length, tab.id).toBeLessThanOrEqual(5);
      for (const route of [...tab.routes, ...tab.sub.flatMap((sub) => sub.routes)]) {
        expect(seen.has(route), `Route ${route} steht doppelt`).toBe(false);
        seen.add(route);
      }
    }
  });
});
