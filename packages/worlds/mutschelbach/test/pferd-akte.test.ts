import { describe, expect, it } from 'vitest';
import { apfel, buerste, geritten, gleicheAkten, hungrig, kennt, mergeAkten, neueAkte, sanitizeAkte, schmutzig, stufe, waehle } from '../src/pferd/akte';
import { neuesPferd, reite, STEIG_DAUER, type PferdUmgebung } from '../src/pferd/reiten';

const vertraut = () => apfel(apfel(apfel(neueAkte())));

describe('Das eigene Pferd', () => {
  it('kennt einen nach drei Äpfeln', () => {
    expect(kennt(apfel(apfel(neueAkte())))).toBe(false);
    expect(kennt(vertraut())).toBe(true);
    expect(apfel(vertraut())).toEqual(vertraut());
  });

  it('bindet sich durch Reiten und Pflegen', () => {
    let a = geritten(vertraut(), 950);
    expect(a.punkte).toBe(9);
    expect([schmutzig(a), hungrig(a)]).toEqual([true, true]);
    a = apfel(buerste(a));
    expect(a.punkte).toBe(14);
    expect(buerste(a)).toBe(a);
    // Kleine Stücke zählen zusammen.
    expect(geritten(geritten(neueAkte(), 60), 60).punkte).toBe(1);
    expect(stufe(geritten(a, 13000))).toBe(4);
  });

  it('gibt den goldenen Sattel erst auf der vierten Stufe', () => {
    let a = vertraut();
    for (let i = 0; i < 3; i += 1) a = waehle(a, 'sattel', i);
    expect(a.sattel).toBe(0);
    a = geritten(a, 13000);
    for (let i = 0; i < 3; i += 1) a = waehle(a, 'sattel', i);
    expect(a.sattel).toBe(3);
  });

  it('verliert beim Zusammenführen nichts und nimmt das jüngere Aussehen', () => {
    const a = waehle(geritten(vertraut(), 500), 'fell', 100);
    const b = waehle(geritten(neueAkte(), 3000), 'name', 200);
    const m = mergeAkten(a, b);
    expect(m).toEqual(mergeAkten(b, a));
    expect([m.aepfel, m.weg, m.punkte, m.fell, m.name]).toEqual([3, 3000, 30, 0, 1]);
  });

  it('räumt fremde Werte auf', () => {
    expect(gleicheAkten(sanitizeAkte(null), neueAkte())).toBe(true);
    expect(sanitizeAkte({ aepfel: 9, punkte: -1, fell: 99, weg: 'x', gebuerstet: 50 })).toEqual({ ...neueAkte(), aepfel: 3, fell: 4 });
  });

  it('steigt nur im Stand und mit Bindung', () => {
    const u: PferdUmgebung = { boden: () => 0, tiefe: () => 0, art: () => 'wiese', blockiert: () => false, grenze: 1000 };
    const lenkung = { kurs: null, schneller: false, langsamer: false, sprung: true };
    const p = neuesPferd(0, 0, 0, 0);
    expect(reite(p, lenkung, u, 0.05)).not.toContain('steigen');
    expect(reite(p, { ...lenkung, darfSteigen: true }, u, 0.05)).toContain('steigen');
    for (let t = 0; t < STEIG_DAUER; t += 0.05) reite(p, { ...lenkung, sprung: false }, u, 0.05);
    expect(p.steigt).toBe(0);
  });
});
