/*
 * Die feste Häuserliste (`stadtNeu/haeuser.ts`) gegen den Plan. Sie wurde an der Welt ohne die neue Stadt abgeleitet
 * (`stadt=alt`); ihr Rest wird in `stadtNeu.test.ts` an der neuen geprüft.
 */
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const { holeSpielWelt } = await import('../src/welt');
const { freizuhalten, mitNeuerStadt } = await import('../src/stadtNeu/viertel');
const { zeilenBau } = await import('../src/stadtNeu/bauten');
const { TRENNZEILEN_HAEUSER } = await import('../src/stadtNeu/haeuser');

describe('Häuserliste der neuen Stadt', () => {
  it('passt zum Plan', () => {
    const grund = holeSpielWelt();
    const neu = mitNeuerStadt(grund, true);
    // Die Fahne am Schachturm hängt erst nach dem Häuserbau am Turm (`befestigen.ts`); gerechnet wird mit ihrer ersten Lage.
    const fahne = (t: { from: string; model: string }) => t.from === 'schachturm' && t.model.startsWith('banner-');
    const teile = [...neu.teile.filter((t) => t.from !== 'stadtneu-zeile' && !fahne(t)), ...grund.teile.filter(fahne)];
    expect(zeilenBau(freizuhalten(teile, neu.blocker.filter((q) => !/^stadtneu-(zeile|haus)/.test(q.from)))).haeuser).toEqual(TRENNZEILEN_HAEUSER);
  });
});
