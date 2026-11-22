/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { ROUTES_WITHOUT_PLACE } from '../apps/web/src/console/consoleTabs';
import router from '../apps/web/src/lib/router.ts?raw';
import screens from '../apps/web/src/console/screens.tsx?raw';

/*
 * Konsole überall (#652, U14): Jede Route aus `router.ts` hat in `console/screens.tsx` einen eigenen Fall, oder sie
 * steht ausdrücklich ohne Rahmen da (Partie, Tisch-Bildschirm, Beamer, Einbettungen, Schauseite). Ein Notbehelf mit
 * der klassischen Seite im Rahmen (`ClassicInFrame`) gibt es nicht mehr.
 */

const routeNames = [...router.matchAll(/\|\s*\{\s*name:\s*'([a-zA-Z]+)'/g)].map((m) => m[1]!);
const cases = new Set([...screens.matchAll(/case '([a-zA-Z]+)':/g)].map((m) => m[1]!));
/** Ohne eigenen Konsolen-Bildschirm, mit Begründung. */
const EXCEPTIONS: Record<string, string> = {
  play: 'Partie (Phase 2)',
  display: 'Tisch-Bildschirm für den Fernseher',
  tournamentBeamer: 'Beamer-Ansicht eines Turniers',
  tournamentEmbed: 'Einbettung in fremde Seiten',
  seriesEmbed: 'Einbettung in fremde Seiten',
};

describe('Konsolen-Routen (#652)', () => {
  it('liest die Routen aus router.ts', () => {
    expect(routeNames.length).toBeGreaterThan(30);
  });
  it('jede Route hat einen Konsolen-Bildschirm oder steht auf der Ausnahmeliste', () => {
    const missing = routeNames.filter((name) => !cases.has(name) && !(name in EXCEPTIONS));
    expect(missing).toEqual([]);
  });
  it('die Ausnahmen haben keinen Platz in der Navigation', () => {
    for (const name of Object.keys(EXCEPTIONS)) expect(ROUTES_WITHOUT_PLACE).toContain(name);
  });
  it('keine klassische Seite im Rahmen mehr', () => {
    expect(screens).not.toMatch(/ClassicInFrame|classicScreen\(/);
  });
});

/*
 * Keine Browser-Rückfragen außerhalb der Partie (#653, U15): `askConfirm`, `askAlert` und `askText` aus
 * `packages/ui/src/konsole/ask.tsx` zeigen in der Konsole ein Fenster. Die Partie (Phase 2) darf sie noch benutzen.
 */
const sources = import.meta.glob<string>('../apps/web/src/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' });
const IN_GAME = ['screens/Play.tsx', 'components/ModeratorPanel.tsx'];

describe('Rückfragen ohne Browser-Fenster', () => {
  it('kein window.confirm/alert/prompt außerhalb der Partie', () => {
    const offenders = Object.entries(sources)
      .filter(([file]) => !IN_GAME.some((allowed) => file.endsWith(allowed)))
      .filter(([, text]) => /window\.(confirm|alert|prompt)\(/.test(text))
      .map(([file]) => file);
    expect(offenders).toEqual([]);
  });
});
