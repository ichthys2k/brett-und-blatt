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
    const neu = mitNeuerStadt(holeSpielWelt(), true);
    expect(zeilenBau(freizuhalten(neu.teile.filter((t) => t.from !== 'stadtneu-zeile'), neu.blocker.filter((q) => !/^stadtneu-(zeile|haus)/.test(q.from)))).haeuser).toEqual(TRENNZEILEN_HAEUSER);
  });
});
