import { DEFAULT_KLOETZCHEN_SEED } from '../src/storage';
import { VOXEL_WATER_LEVEL, hashVoxelSeed, terrainColumnHeight, VOXEL_VILLAGE_PROPS, VOXEL_TABLE_SITES, VOXEL_HOUSE_SITES, VOXEL_LANTERN_SITES, VOXEL_SIGN_SITES, isVillagePath } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { BAENKE, FEUER, STUEMPFE, nahBeiTafel } from '../src/platz';
import { DECKEL_OFFEN, KLOETZCHEN_ORTE, STAND_BREITE, STAND_ID, STAND_MITTE, STAND_TIEFE, TRUHE_BLOCK, TRUHE_ID, deckelSchritt, nearestOrt, orteEnabled, truhenZustand } from '../src/orte';
import { KLOETZCHEN_VARIANT, nearestSiteIndex } from '../src/variante';
import { KLOETZCHEN_ITEMS } from '../src/hud';

describe('Rätsel-Truhe und Mutschelstand (Refs #1770, #1769)', () => {
  it('hat zwei Orte mit eigenem Namen, im Dorf von Klötzchenland', () => {
    expect(KLOETZCHEN_VARIANT.places).toBe(KLOETZCHEN_ORTE);
    expect(KLOETZCHEN_ORTE.map((p) => p.id)).toEqual([TRUHE_ID, STAND_ID]);
    for (const p of KLOETZCHEN_ORTE) expect(p.primaryKey).toBe(true);
  });

  it('die Truhe steht frei: nicht auf Weg, Tisch, Haus, Laterne oder Schild, und im Startbereich', () => {
    const [x, z] = TRUHE_BLOCK;
    expect(isVillagePath(x, z)).toBe(false);
    for (const [tx, tz] of [...VOXEL_TABLE_SITES, ...VOXEL_LANTERN_SITES, ...VOXEL_SIGN_SITES]) expect([tx, tz]).not.toEqual([x, z]);
    for (const [hx, hz] of VOXEL_HOUSE_SITES) expect(x >= hx && x < hx + 5 && z >= hz && z < hz + 5).toBe(false);
    for (const p of VOXEL_VILLAGE_PROPS) expect(x >= p.x && x < p.x + p.w && z >= p.z && z < p.z + p.d).toBe(false);
    // Treffpunkt-Platz (L5): weder Tafel noch Feuer noch eine Bank oder ein Stumpf in Reichweite (dort läuft eine eigene Zeile).
    const c = { x: x + 0.5, z: z + 0.5 };
    expect(nahBeiTafel(c.x, c.z)).toBe(false);
    expect(Math.hypot(c.x - FEUER.x, c.z - FEUER.z)).toBeGreaterThan(3);
    for (const b of BAENKE) expect(Math.hypot(c.x - b.mitte.x, c.z - b.mitte.z)).toBeGreaterThan(2.5);
    for (const st of STUEMPFE) expect(Math.hypot(c.x - st.x, c.z - st.z)).toBeGreaterThan(2.5);
    expect(Math.hypot(x - KLOETZCHEN_VARIANT.spawn[0], z - KLOETZCHEN_VARIANT.spawn[1])).toBeLessThan(4);
  });

  it('der Stand steht frei auf trockenem Ufer: nicht auf Platz, Tischen, Brunnen oder Häusern, vor ihm Platz für die Kundschaft', () => {
    const x0 = STAND_MITTE[0] - STAND_BREITE / 2;
    const x1 = STAND_MITTE[0] + STAND_BREITE / 2 + 1; // mit Schild
    const z0 = STAND_MITTE[1] - STAND_TIEFE / 2;
    const z1 = STAND_MITTE[1] + STAND_TIEFE / 2;
    const overlaps = (rx: number, rz: number, w: number, d: number) => x0 < rx + w && x1 > rx && z0 < rz + d && z1 > rz;
    for (const p of VOXEL_VILLAGE_PROPS) expect(overlaps(p.x, p.z, p.w, p.d)).toBe(false);
    for (const [hx, hz] of VOXEL_HOUSE_SITES) expect(overlaps(hx, hz, 5, 5)).toBe(false);
    for (const [tx, tz] of [...VOXEL_TABLE_SITES, ...VOXEL_LANTERN_SITES, ...VOXEL_SIGN_SITES]) expect(overlaps(tx, tz, 1, 1)).toBe(false);
    // Gelände: der Grundriss liegt über dem Wasser (Seed von Klötzchenland) und höchstens zwei Blöcke schief.
    const seed = hashVoxelSeed(DEFAULT_KLOETZCHEN_SEED);
    const heights = [x0, STAND_MITTE[0], x1 - 1].flatMap((x) => [z0, STAND_MITTE[1], z1].map((z) => terrainColumnHeight(Math.floor(x), Math.floor(z), seed)));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(VOXEL_WATER_LEVEL);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
    // Die Kundschaft steht südlich vor dem Stand, im Ort, aber außerhalb der Tisch-Reichweite.
    const stand = KLOETZCHEN_ORTE.find((p) => p.id === STAND_ID)!;
    expect(stand.at[1] + 0.5).toBeGreaterThan(z1);
    expect(nearestSiteIndex(KLOETZCHEN_VARIANT.tableSites, stand.at[0] + 0.5, stand.at[1] + 0.5)).toBeNull();
  });

  it('findet den nächsten Ort nur in Reichweite, die Tische bleiben für sich', () => {
    expect(nearestOrt(TRUHE_BLOCK[0] + 0.5, 12, TRUHE_BLOCK[1] + 1.2)).toBe(TRUHE_ID);
    expect(nearestOrt(17.5, 9, 12.5)).toBe(STAND_ID);
    expect(nearestOrt(40, 12, 40)).toBeNull();
    expect(nearestOrt(8.5, 12, 8.5)).toBeNull(); // Startpunkt (8, 8): erst ein paar Schritte gehen
    // Kein Ort liegt in Reichweite eines Spieltischs (dort gewinnt der Tisch).
    for (const p of KLOETZCHEN_ORTE) expect(nearestSiteIndex(KLOETZCHEN_VARIANT.tableSites, p.at[0] + 0.5, p.at[1] + 0.5)).toBeNull();
  });

  it('Zustand der Truhe: zu, offen, leer', () => {
    expect(truhenZustand({ solved: false }, false)).toBe('zu');
    expect(truhenZustand({ solved: true }, false)).toBe('offen');
    expect(truhenZustand({ solved: true }, true)).toBe('leer');
  });

  it('der Deckel klappt gleichmäßig auf und zu, ohne zu überschwingen', () => {
    let a = 0;
    let steps = 0;
    while (a !== DECKEL_OFFEN && steps < 200) {
      const next = deckelSchritt(a, true, 1 / 60);
      expect(next).toBeLessThanOrEqual(a);
      expect(next).toBeGreaterThanOrEqual(DECKEL_OFFEN);
      a = next;
      steps += 1;
    }
    expect(a).toBe(DECKEL_OFFEN);
    expect(steps).toBeLessThan(60);
    expect(deckelSchritt(a, false, 10)).toBe(0);
    expect(deckelSchritt(0, false, 1 / 60)).toBe(0);
  });

  it('Schalter ?orte=0 blendet die Orte aus', () => {
    expect(orteEnabled('')).toBe(true);
    expect(orteEnabled('?orte=0')).toBe(false);
    expect(orteEnabled('#/welt/kloetzchenland?orte=aus')).toBe(false);
    expect(orteEnabled('?orte=1')).toBe(true);
  });

  it('die Belohnung ist ein Erinnerungsstück: kein Block, nicht auf die Leiste', () => {
    const brezel = KLOETZCHEN_ITEMS.find((i) => i.id === 'brezel')!;
    expect(brezel.name).toBe('Mutschel');
    expect(brezel.tags).toContain('zutat');
  });
});
