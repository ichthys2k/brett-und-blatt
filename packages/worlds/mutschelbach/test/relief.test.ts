import { aufAlbtrauf, aufstiegAbstand } from '../src/albtrauf';
import { describe, expect, it } from 'vitest';
import { massiv } from '../src/gebirge';
import { gratHoehe } from '../src/kranz';
import { seedNumber } from '../src/rng';
import { ALB_FUSS, imStausee, kantenAbstand } from '../src/geo';
import { ACHALM, echazDistance, traufZ } from '../src/geografie';
import { ACHALM_KUPPE, BETT_Y, MAX_STEIGUNG, WASSER_Y, buildRelief } from '../src/relief';
import { STADT_R, WELT_R, WELT_SEED } from '../src/spec';
import { buildWelt, hangTempo } from '../src/welt';
import { schrittKlangAt } from '../src/untergrund';
import { aufLandstrasse } from '../src/geografie';

const r = buildRelief(WELT_SEED);

describe('Relief (Gelände, glatt)', () => {
  it('ist deterministisch und endlich', () => {
    const again = buildRelief(WELT_SEED);
    for (const [x, z] of [[0, 0], [300, -200], [-900, 600], [ACHALM.x, ACHALM.z]] as const) {
      expect(again.y(x, z)).toBe(r.y(x, z));
      expect(Number.isFinite(r.y(x, z))).toBe(true);
    }
  });

  it('hält die Stadt innerhalb der Mauer eben auf Höhe 0', () => {
    for (let x = -STADT_R; x <= STADT_R; x += 7) for (let z = -STADT_R; z <= STADT_R; z += 7) expect(r.y(x, z)).toBeCloseTo(0, 6);
  });

  it('trägt die Burg auf einer ebenen Kuppe der Achalm', () => {
    expect(r.y(ACHALM.x, ACHALM.z)).toBeCloseTo(ACHALM_KUPPE, 6);
    expect(r.y(ACHALM.x + 14, ACHALM.z - 14)).toBeCloseTo(ACHALM_KUPPE, 3);
    expect(r.y(ACHALM.x + 100, ACHALM.z)).toBeLessThan(ACHALM_KUPPE - 10);
  });

  it('schneidet die Echaz ein, mit Brücke bei x = 0, und hebt den Albtrauf an', () => {
    expect(r.y(-265, 0)).toBeLessThan(WASSER_Y - 1.5);
    expect(echazDistance(0, 280)).toBeLessThan(1);
    expect(r.y(0, 280)).toBeCloseTo(BETT_Y, 6);
    expect(r.y(0, traufZ(0) + 200)).toBeGreaterThan(50);
    // Am Südrand steht keine Wand.
    expect(r.y(0, WELT_R)).toBeLessThan(r.y(0, WELT_R - 400) + 100);
  });

  it('hat überwiegend begehbare Hänge', () => {
    let n = 0;
    let steil = 0;
    let max = 0;
    for (let x = -1200; x <= 1200; x += 24) {
      for (let z = -1200; z <= 1200; z += 24) {
        // Die Grate zwischen den Ländern sind mit Absicht steil (nur die Pässe führen hindurch).
        if (gratHoehe(seedNumber(WELT_SEED), x, z, Infinity) > 0) continue;
        // Und die Hochalb: ein Gebirge, durch das Wege führen (`gebirge.test.ts`).
        if (massiv(seedNumber(WELT_SEED), x, z) > 0) continue;
        // Und die Hänge der Alb: Oben steht Fels, hinauf führen Steigen (`neue-landschaft.test.ts`).
        const kante = kantenAbstand(x, z);
        if (kante > -ALB_FUSS && kante < 20) continue;
        // Und der Damm des Stausees.
        if (imStausee(x, z, 12)) continue;
        // Ebenso die Felswand unter dem Schlösschen Lichtenstein.
        if (aufAlbtrauf(x, z) || aufstiegAbstand(x, z) < 12) continue;
        n += 1;
        const s = r.steigung(x, z);
        max = Math.max(max, s);
        if (s > MAX_STEIGUNG) steil += 1;
      }
    }
    expect(steil / n).toBeLessThan(0.05);
    expect(max).toBeLessThan(3);
  });

  it('läuft eine Figur über Wiese und stoppt vor zu steilen Hängen', () => {
    const welt = buildWelt(WELT_SEED, 300);
    let [x, z] = [0, -120] as [number, number];
    for (let i = 0; i < 20; i += 1) [x, z] = welt.gehe(x, z, 0.5, 0, 0.4);
    expect(x).toBeGreaterThan(5);
    // An einem Hang über 1,1 Steigung bergauf: kein Schritt darf mehr als MAX_STEIGUNG steigen.
    let probe: [number, number] | null = null;
    for (let px = -1200; px <= 1200 && !probe; px += 8) for (let pz = -1200; pz <= 1200 && !probe; pz += 8) if (r.steigung(px, pz) > 1.1) probe = [px, pz];
    expect(probe).not.toBeNull();
    const [px, pz] = probe!;
    const g: [number, number] = [r.y(px + 1, pz) - r.y(px - 1, pz), r.y(px, pz + 1) - r.y(px, pz - 1)];
    const len = Math.hypot(g[0], g[1]);
    const [nx, nz] = welt.gehe(px, pz, (g[0] / len) * 0.3, (g[1] / len) * 0.3, 0.4);
    const weg = Math.hypot(nx - px, nz - pz);
    if (weg > 1e-9) expect((r.y(nx, nz) - r.y(px, pz)) / weg).toBeLessThanOrEqual(MAX_STEIGUNG + 1e-9);
  });

  it('macht bergauf langsamer und bergab etwas schneller', () => {
    const hang = { y: (px: number) => px * 0.5, steigung: () => 0.5 };
    const [auf] = hangTempo(hang, 0, 0, 1, 0);
    const [ab] = hangTempo(hang, 0, 0, -1, 0);
    expect(auf).toBeLessThan(1);
    expect(auf).toBeGreaterThan(0.3);
    expect(Math.abs(ab)).toBeGreaterThan(1);
    expect(Math.abs(ab)).toBeLessThanOrEqual(1.25);
    const flach = { y: () => 0, steigung: () => 0 };
    expect(hangTempo(flach, 0, 0, 1, 0)).toEqual([1, 0]);
  });

  it('wählt Schrittklang nach Untergrund und färbt Landstraßen als Weg', () => {
    expect(schrittKlangAt(r, 0, 10)).toBe('schritt-stein');
    expect(schrittKlangAt(r, 60, 286)).toBeNull();
    expect(aufLandstrasse(0, 150)).toBe(true);
    expect(aufLandstrasse(40, 150)).toBe(false);
    // Neue Stadt: Vor dem Südtor (x = 6) liegt die Straße unter dem Hauptbogen und schwenkt bis zur Flur auf x = 0.
    expect(aufLandstrasse(9, 115)).toBe(true);
    expect(aufLandstrasse(-1, 115)).toBe(false);
    expect(aufLandstrasse(-3, 124)).toBe(true);
    expect(aufLandstrasse(150, 0)).toBe(true);
    expect(aufLandstrasse(-150, 0)).toBe(false);
  });

  it('setzt Straßen nur noch innerhalb der Stadt als Kacheln', () => {
    const welt = buildWelt(WELT_SEED, 300);
    for (const t of welt.teile) if (t.from === 'strassen') expect(Math.max(Math.abs(t.pos[0]), Math.abs(t.pos[2]))).toBeLessThanOrEqual(STADT_R + 0.1);
  });
});
