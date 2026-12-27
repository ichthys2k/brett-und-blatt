import { describe, expect, it } from 'vitest';
import { isValidMutschelEvent } from '../src/sozial';
import { buildRelief, schlittenBahn } from '../src/relief';
import { flaeche, weltOrt } from '../src/schlitten/bahn';
import { zielS } from '../src/schlitten/fahrt';
import { istSchlittenEreignis } from '../src/schlitten/gemeinsam';
import { platz, rennSchritt, startFreundeRennen } from '../src/schlitten/rennen';

const bahn = schlittenBahn();
const ruhe = { seite: 0, ducken: false, bremsen: false, sprung: false };
const wer = [
  { id: 'a', name: 'Anna' },
  { id: 'b', name: 'Ben' },
];

describe('Schlittenrennen mit Freunden', () => {
  it('alle Geräte vergeben dieselben Startspuren', () => {
    const beiA = startFreundeRennen(bahn, 'a', wer);
    const beiB = startFreundeRennen(bahn, 'b', wer);
    expect(beiA.gegner.map((g) => g.name)).toEqual(['Ben']);
    expect(beiA.gegner[0]!.f.d).toBe(beiB.f.d);
    expect(beiB.gegner[0]!.f.d).toBe(beiA.f.d);
    expect(beiA.f.d).not.toBe(beiB.f.d);
  });

  it('der ferne Schlitten folgt seinem gemeldeten Stand, ohne zu rempeln', () => {
    const r = startFreundeRennen(bahn, 'a', wer);
    const g = r.gegner[0]!;
    Object.assign(g.fern!, { s: r.f.s + 40, d: r.f.d, y: r.f.y, v: 10, alter: 0 });
    for (let i = 0; i < 30; i += 1) rennSchritt(bahn, r, ruhe);
    expect(g.f.s).toBeGreaterThan(r.f.s + 20);
    expect(platz(r)).toBe(2);
    expect(r.f.stoesse).toBe(0);
  });

  it('wer lange nichts meldet, fährt nicht mehr mit; wer im Ziel ist, bleibt in der Wertung', () => {
    const r = startFreundeRennen(bahn, 'a', wer);
    for (let i = 0; i < 700; i += 1) rennSchritt(bahn, r, ruhe);
    expect(r.gegner).toHaveLength(0);
    const fertig = startFreundeRennen(bahn, 'a', wer);
    Object.assign(fertig.gegner[0]!.f, { ziel: 100, s: zielS(bahn) });
    for (let i = 0; i < 700; i += 1) rennSchritt(bahn, fertig, ruhe);
    expect(fertig.gegner).toHaveLength(1);
    expect(platz(fertig)).toBe(2);
  });

  it('Ereignisse tragen nur Zahlen und Kennungen und gelten nur vom Absender selbst', () => {
    const ok = [{ k: 'ruf' }, { k: 'mit', zu: 'b' }, { k: 'los', wer: ['a', 'b'] }, { k: 'stand', s: 12, d: -1, y: 300, v: 20 }, { k: 'ziel', ms: 110_000 }, { k: 'raus' }];
    for (const n of ok) {
      expect(isValidMutschelEvent({ type: 'schlitten', by: 'a', ...n }, 'a')).toBe(true);
      expect(isValidMutschelEvent({ type: 'schlitten', by: 'a', ...n }, 'b')).toBe(false);
    }
    const falsch = [{ k: 'text', t: 'hallo' }, { k: 'mit' }, { k: 'los', wer: ['a', 'a'] }, { k: 'los', wer: Array.from({ length: 9 }, (_, i) => `x${i}`) }, { k: 'stand', s: Number.NaN, d: 0, y: 0, v: 0 }, { k: 'ziel', ms: -5 }];
    for (const n of falsch) expect(istSchlittenEreignis({ type: 'schlitten', by: 'a', ...n })).toBe(false);
  });
});

describe('Start der Schlittenbahn', () => {
  it('wer dort zu Fuß steht, steckt nicht unter dem Schnee der Bahn', () => {
    const boden = buildRelief().y;
    for (let s = 0; s <= 24; s += 3) {
      for (let d = -9; d <= 9; d += 1) {
        const [x, z] = weltOrt(bahn, s, d);
        expect(flaeche(bahn, s, d).y - boden(x, z), `s ${s}, d ${d}`).toBeLessThan(1);
      }
    }
  });
});
