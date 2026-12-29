import { describe, expect, it } from 'vitest';
import { AMMER_KIRCHE, AMMER_ORTE, ERDHAEUSER, STUBE, ammerNetze, baueBiome, imErdhaus } from '../src';
import { ALLE_BIOME } from '../src/biome/index';
import { standHoehe } from '../src/bruecke';
import { AMMER_DOERFER, AMMER_WEG, DORF_WEGE, ROSECK, ROSECK_WEG, ammerPflaster } from '../src/geo/ammerauen';
import { flussDistance } from '../src/geo/heimat';
import { NEUE_LANDSCHAFT } from '../src/geo/landschaft';
import { altesLand } from '../src/geo/kueste';
import { regenwaldTiefe } from '../src/geo/tuebingen';
import { Kollision } from '../src/kollision';
import { landschaftAn } from '../src/landschaften';
import { WASSER_Y } from '../src/relief';
import { seedNumber } from '../src/rng';
import { WELT_SEED } from '../src/spec';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const y = welt.relief.y;

describe.runIf(NEUE_LANDSCHAFT)('Ammerauen', () => {
  it('liegt auf neuem Land, der Regenwald behält das alte', () => {
    for (const o of Object.values(AMMER_ORTE)) {
      expect(altesLand(seedNumber(WELT_SEED), o.x, o.z), o.name).toBeGreaterThan(-60);
      expect(y(o.x, o.z), o.name).toBeGreaterThan(WASSER_Y + 1);
      expect(landschaftAn(o.x, o.z)?.name).toBe('Ammerauen');
    }
    for (let z = -2100; z < -1500; z += 20) {
      for (let x = -1500; x < -1200; x += 20) {
        // Was klar an Land lag, ist weiter Wald.
        if (altesLand(seedNumber(WELT_SEED), x, z) < -130 && x > -1420) expect(regenwaldTiefe(x, z), `${x}, ${z}`).toBeGreaterThan(0);
      }
    }
  });

  it('hat die Kirche mit dem grünen Dach in Pfäffingen, nicht in Entringen', () => {
    const zu = (o: { x: number; z: number }) => Math.hypot(AMMER_KIRCHE.x - o.x, AMMER_KIRCHE.z - o.z);
    expect(zu(AMMER_ORTE.pfaeffingen)).toBeLessThan(50);
    expect(zu(AMMER_ORTE.entringen)).toBeGreaterThan(90);
  });

  it('stellt jedes Erdhaus auf einen ebenen, trockenen Vorplatz', () => {
    for (const h of ERDHAEUSER) {
      for (const dx of [-2, 0, 2]) expect(y(h.x + dx, h.z + h.r * 0.45 + 2), h.id).toBeCloseTo(h.y, 0);
      expect(flussDistance(h.x, h.z), h.id).toBeGreaterThan(20);
    }
  });

  it('führt ohne steile Stellen von Tübingen nach Entringen', () => {
    let vor: number | null = null;
    for (let i = 1; i < AMMER_WEG.length; i += 1) {
      const [[ax, az], [bx, bz]] = [AMMER_WEG[i - 1]!, AMMER_WEG[i]!];
      const lang = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < lang; t += 2) {
        const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
        const h = standHoehe(welt.relief, x, z);
        // Die Furt ist knietief.
        expect(h, `${x}, ${z}`).toBeGreaterThan(WASSER_Y - 0.5);
        if (vor !== null) expect(Math.abs(h - vor) / 2, `${x}, ${z}`).toBeLessThan(0.75);
        expect(welt.kollision.blocked(x, z, 0.4), `${x}, ${z}`).toBe(false);
        vor = h;
      }
    }
  });

  it('lässt in die Stube hinein, und drinnen wächst nichts', () => {
    let [x, z] = [STUBE.x, STUBE.z + STUBE.r];
    for (let i = 0; i < 85; i += 1) [x, z] = welt.gehe(x, z, 0, -0.1, 0.35);
    expect(z).toBeLessThan(STUBE.z + 1);
    expect(imErdhaus(x, z)).toBe(true);
    expect(ammerPflaster(STUBE.x, STUBE.z, 0)).toBeGreaterThan(0);
    const zier = new Kollision(baueBiome(welt, ALLE_BIOME).blocker);
    expect(zier.blocked(STUBE.x, STUBE.z, 3)).toBe(false);
  });

  it('führt durch die Weinberge in den Hof von Schloss Roseck, der Schönbuch bleibt Regenwald', () => {
    let vor: number | null = null;
    for (let i = 1; i < ROSECK_WEG.length; i += 1) {
      const [[ax, az], [bx, bz]] = [ROSECK_WEG[i - 1]!, ROSECK_WEG[i]!];
      const lang = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < lang; t += 1) {
        const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
        const h = standHoehe(welt.relief, x, z);
        if (vor !== null) expect(Math.abs(h - vor), `${x}, ${z}`).toBeLessThan(0.8);
        expect(welt.kollision.blocked(x, z, 0.4), `${x}, ${z}`).toBe(false);
        vor = h;
      }
    }
    expect(vor).toBeCloseTo(ROSECK.y, 0);
    expect(y(ROSECK.x - 30, ROSECK.z + 10)).toBeLessThan(ROSECK.y - 6);
    expect(regenwaldTiefe(ROSECK.x + 40, ROSECK.z)).toBeGreaterThan(0);
  });

  it('bettet die Erdhäuser hinten und seitlich ins Erdreich, die Stube bleibt eben', () => {
    for (const h of ERDHAEUSER) {
      expect(y(h.x, h.z - h.r * 0.95 - 1.5), h.id).toBeGreaterThan(h.y + h.r * 0.4);
      expect(y(h.x - h.r - 1, h.z - h.r * 0.5), h.id).toBeGreaterThan(h.y + h.r * 0.2);
    }
    for (let dx = -4; dx <= 4; dx += 1) for (let dz = -4; dz <= 3; dz += 1) expect(y(STUBE.x + dx, STUBE.z + dz)).toBeCloseTo(STUBE.y, 1);
  });

  it('führt auf trockenem, begehbarem Weg zu den vier Teilorten', () => {
    for (const weg of DORF_WEGE) {
      let vor: number | null = null;
      for (let i = 1; i < weg.length; i += 1) {
        const [[ax, az], [bx, bz]] = [weg[i - 1]!, weg[i]!];
        const lang = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < lang; t += 1) {
          const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
          const h = standHoehe(welt.relief, x, z);
          expect(h, `${x}, ${z}`).toBeGreaterThan(WASSER_Y - 0.5);
          if (vor !== null) expect(Math.abs(h - vor), `${x}, ${z}`).toBeLessThan(0.8);
          expect(welt.kollision.blocked(x, z, 0.4), `${x}, ${z}`).toBe(false);
          vor = h;
        }
      }
    }
  });

  it('gibt jedem Teilort Erdhäuser', () => {
    for (const o of Object.values(AMMER_DOERFER)) {
      expect(ERDHAEUSER.filter((h) => Math.hypot(h.x - o.x, h.z - o.z) < 60).length, o.name).toBeGreaterThanOrEqual(3);
    }
  });

  it('spart auf niedrigen Grafikstufen mehr als die Hälfte und zeichnet je Ort zwei Netze', () => {
    const zahl = (schlicht: boolean) => ammerNetze(y, schlicht).gruppen.flatMap((g) => [g.fest, g.licht, g.gras]).filter((n) => n.dreiecke > 0);
    const summe = (l: ReturnType<typeof zahl>) => l.reduce((a, n) => a + n.dreiecke, 0);
    expect(zahl(true).length).toBeLessThanOrEqual(14);
    expect(summe(zahl(true))).toBeLessThan(summe(zahl(false)) * 0.6);
  });

  it('bleibt in wenigen Netzen klein', () => {
    const { gruppen } = ammerNetze(y);
    const netze = gruppen.flatMap((g) => [g.fest, g.licht, g.gras]).filter((n) => n.dreiecke > 0);
    expect(netze.length).toBeLessThanOrEqual(21);
    expect(netze.reduce((a, n) => a + n.dreiecke, 0)).toBeLessThan(90_000);
  });
});
