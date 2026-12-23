import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { threeDExperiments, threeDGames } from '../src/lib/dreiD';

/** `scripts/welten-bilder.mjs` nimmt für jede Kachel der Sammelseite „Mutschelland 3D“ Bild und Clip auf; keine darf fehlen (die VR-App ist eine fremde Seite). */
describe('Vorschaubilder der 3D-Welten', () => {
  it('das Aufnahmeskript kennt genau die Welten der Sammelseite', () => {
    const source = readFileSync(new URL('../../../scripts/welten-bilder.mjs', import.meta.url), 'utf8');
    const block = source.slice(source.indexOf('const WORLDS = {'), source.indexOf('/** Änderungen hier betreffen'));
    const ids = [...block.matchAll(/^ {2}'?([a-z0-9-]+)'?: \{ hash:/gm)].map((match) => match[1]);
    const tiles = [...new Set([...threeDGames(), ...threeDExperiments()].filter((game) => !game.external).map((game) => game.id))];
    expect(ids.sort()).toEqual(tiles.sort());
  });
});
