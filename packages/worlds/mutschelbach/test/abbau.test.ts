import { firmMaterial, heightAt, tileKey, toCm, HEIGHT_MIN, type HeightField, type LiveField, type MaterialId } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { TRAUF_STELLEN } from '../src/trauf';
import { HOME_STRATA, TerrainSource, bodenFehlt, digRefusal, groundField, withTerrain } from '../src/abbau';
import { FRISCH, KACHEL, KULISSE, KulissenAbbau, baueKachel, kulissenPunkt } from '../src/gelaende';
import { GRASFELD, feldPruefzahl, grasImFeld } from '../src/grasnarbe';
import { weltAbschnitte } from '../src/physik';
import { seedNumber } from '../src/rng';
import { WELT_SEED } from '../src/spec';
import { holeSpielWelt } from '../src/welt';

const welt = holeSpielWelt();
const seed = seedNumber(WELT_SEED);
/** Wiese ohne Bauten nordöstlich der Stadt. */
const [TX, TZ] = [5, -6];

/** Einfaches Feld aus einer Kachel: Höhen werden direkt gesetzt. */
class TestField implements LiveField {
  private readonly cms = new Map<string, number>();
  rev = 0;
  constructor(private readonly ground: HeightField, private readonly tiles: readonly string[] = [tileKey(TX, TZ)]) {}
  covers(tx: number, tz: number) {
    return this.tiles.includes(tileKey(tx, tz));
  }
  cm(i: number, j: number) {
    return this.cms.get(`${i},${j}`) ?? this.ground.cm(i, j);
  }
  surface(i: number, j: number) {
    return this.cms.has(`${i},${j}`) ? { material: 2 as MaterialId, loose: true } : null;
  }
  revision() {
    return this.rev;
  }
  dig(i: number, j: number, by: number) {
    this.cms.set(`${i},${j}`, this.cm(i, j) - by);
    this.rev += 1;
  }
}

function aufbau() {
  const source = new TerrainSource();
  const relief = withTerrain(welt.relief, source);
  const field = new TestField(groundField(welt.relief));
  return { source, relief, field };
}
const [PI, PJ] = [TX * 32 + 16, TZ * 32 + 16];

describe('Relief mit Abbau', () => {
  it('ohne Feld ist alles bitgleich, mit Feld nur die offene Kachel anders', () => {
    const { source, relief, field } = aufbau();
    const orte = [[3.3, 7.1], [PI * 2 + 0.7, PJ * 2 + 0.4], [-200.5, 310.2], [(TX + 1) * 64 + 0.1, TZ * 64 + 5]] as const;
    for (const [x, z] of orte) expect(relief.y(x, z)).toBe(welt.relief.y(x, z));
    expect(relief.version).toBe(welt.relief.version);
    source.set(field);
    field.dig(PI, PJ, 300);
    for (const [x, z] of orte.filter((_, k) => k !== 1)) expect(relief.y(x, z)).toBe(welt.relief.y(x, z));
    expect(relief.y(PI * 2, PJ * 2)).toBeCloseTo(toCm(welt.relief.y(PI * 2, PJ * 2)) / 100 - 3, 6);
    expect(relief.y(PI * 2 + 0.7, PJ * 2 + 0.4)).toBe(heightAt(field, PI * 2 + 0.7, PJ * 2 + 0.4));
  });

  it('nur offene Kacheln veralten, auch beim Wechsel des Felds', () => {
    const { source, relief, field } = aufbau();
    const stand = (tx: number, tz: number) => relief.stand!(tx * 64, tz * 64, (tx + 1) * 64, (tz + 1) * 64);
    const [vorher, neben] = [stand(TX, TZ), stand(TX + 1, TZ)];
    source.set(field);
    const offen = stand(TX, TZ);
    expect(offen).not.toBe(vorher);
    field.dig(PI, PJ, 10);
    expect(stand(TX, TZ)).not.toBe(offen);
    expect(stand(TX + 1, TZ)).toBe(neben);
    source.set(null);
    expect(stand(TX, TZ)).toBe(vorher);
    source.set(new TestField(groundField(welt.relief)));
    expect(stand(TX, TZ)).not.toBe(offen);
  });
});

describe('Netz mit Abbau', () => {
  it('liegt auf dem Feld, färbt nur Freigelegtes und lässt den Nachbarn bitgleich', () => {
    const { source, relief, field } = aufbau();
    const grund = baueKachel(welt.relief, seed, TX, TZ, 2);
    expect(baueKachel(relief, seed, TX, TZ, 2)).toEqual(grund);
    source.set(field);
    field.dig(PI, PJ, 400);
    const netz = baueKachel(relief, seed, TX, TZ, 2);
    const p = 16 * 33 + 16;
    for (let k = 0; k < 33 * 33; k += 1) {
      const [x, z] = [netz.positions[k * 3]!, netz.positions[k * 3 + 2]!];
      // Der rechte und untere Rand gehört der Nachbarkachel und ist dort nicht auf Zentimeter gerundet.
      expect(Math.abs(netz.positions[k * 3 + 1]! - field.cm(x / 2, z / 2) / 100)).toBeLessThan(0.0051);
      expect(netz.felder[k * 4] === 1 && netz.colors[k * 3] !== grund.colors[k * 3]).toBe(k === p);
      // Frisches bleibt frei von Schnee.
      expect(netz.felder[k * 4 + 3] === FRISCH).toBe(k === p);
    }
    // Rand zur geschlossenen Kachel: Licht wie im Grundgelände.
    expect([...netz.normals.slice(0, 33 * 3)]).toEqual([...grund.normals.slice(0, 33 * 3)]);
    expect(baueKachel(relief, seed, TX + 1, TZ, 2)).toEqual(baueKachel(welt.relief, seed, TX + 1, TZ, 2));
  });
});

describe('Ferne Kulisse mit Abbau', () => {
  /** Fertige Kulisse wie in `ui/Kulisse.ts`, die nur nah am Grabungsort echte Höhen hat. */
  function kulisse(relief: typeof welt.relief) {
    const n = (2 * KULISSE.halb) / KULISSE.schritt + 1;
    const [positions, colors, normals] = [new Float32Array(n * n * 3), new Float32Array(n * n * 3), new Float32Array(n * n * 3)];
    for (let p = 0; p < n * n; p += 1) {
      const [x, z] = [(p % n) * KULISSE.schritt - KULISSE.halb, Math.floor(p / n) * KULISSE.schritt - KULISSE.halb];
      positions.set([x, 0, z], p * 3);
      if (Math.hypot(x - PI * 2, z - PJ * 2) > 400) continue;
      const { y, farbe } = kulissenPunkt(relief, seed, x, z);
      positions[p * 3 + 1] = y;
      colors.set(farbe, p * 3);
    }
    return { n, positions, colors, normals, abbau: new KulissenAbbau(relief, seed, positions, colors, normals) };
  }

  it('zieht nur Punkte über abgetragenem Boden nach und kehrt ohne Feld zurück', () => {
    const { source, relief, field } = aufbau();
    const k = kulisse(relief);
    const [positions, colors] = [k.positions.slice(), k.colors.slice()];
    const runde = () => k.abbau.pruefe(k.n * k.n);
    expect(runde()).toBeNull();
    source.set(field);
    // Unberührtes offenes Gelände sieht aus wie zuvor.
    expect(runde()).toBeNull();
    for (let a = 0; a < 32; a += 1) for (let b = 0; b < 32; b += 1) field.dig(TX * 32 + a, TZ * 32 + b, 900);
    const neu = runde()!;
    const tiefer: number[] = [];
    for (let p = 0; p < k.n * k.n; p += 1) if (k.positions[p * 3 + 1] !== positions[p * 3 + 1]) tiefer.push(p);
    expect(tiefer.length).toBeGreaterThan(0);
    for (const p of tiefer) {
      expect(k.positions[p * 3 + 1]!).toBeLessThan(positions[p * 3 + 1]!);
      expect(Math.abs(k.positions[p * 3]! - (TX + 0.5) * KACHEL)).toBeLessThanOrEqual((KACHEL + KULISSE.schritt) / 2);
      expect(p >= neu.von && p < neu.bis).toBe(true);
    }
    expect(k.normals.some((v) => v !== 0)).toBe(true);
    expect(runde()).toBeNull();
    source.set(null);
    expect(runde()).not.toBeNull();
    expect(k.positions).toEqual(positions);
    expect(k.colors).toEqual(colors);
  });

  it('ein einzelnes tiefes Loch färbt keine 96 m um', () => {
    const { source, relief, field } = aufbau();
    const vorher = kulissenPunkt(relief, seed, 384, -384);
    source.set(field);
    field.dig(PI, PJ, 900);
    const nachher = kulissenPunkt(relief, seed, 384, -384);
    expect(vorher.y - nachher.y).toBeLessThan(0.5);
    nachher.farbe.forEach((c, k) => expect(Math.abs(c - vorher.farbe[k]!)).toBeLessThan(0.02));
  });
});

describe('Gewachsenes ohne Boden', () => {
  it('fehlt erst, wo mehr als ein halber Meter abgetragen ist, auch in der Physik', () => {
    const { source, relief, field } = aufbau();
    const [x, z] = [PI * 2, PJ * 2];
    const abschnitt = [Math.floor(x / 128), Math.floor(z / 128)] as const;
    const fern = () => [{ x0: x - 1, z0: z - 1, x1: x + 1, z1: z + 1, from: 'deko' as const }];
    const s = weltAbschnitte({ relief, blocker: [] }, undefined, fern);
    const da = () => [...s.at(...abschnitt), ...s.live!.at(...abschnitt)].filter((c) => c.id.startsWith('fern-')).length;
    expect(bodenFehlt(relief, x, z)).toBe(false);
    expect(da()).toBe(1);
    source.set(field);
    expect(da()).toBe(1);
    field.dig(PI, PJ, 40);
    expect([bodenFehlt(relief, x, z), da()]).toEqual([false, 1]);
    const stand = s.live!.revision(...abschnitt);
    field.dig(PI, PJ, 40);
    expect([bodenFehlt(relief, x, z), da()]).toEqual([true, 0]);
    expect(s.live!.revision(...abschnitt)).not.toBe(stand);
  });
});

describe('Gras', () => {
  it('wächst nicht auf Freigelegtem und meldet nur betroffene Felder', () => {
    const { source, relief, field } = aufbau();
    source.set(field);
    const [cx, cz] = [Math.floor((PI * 2) / GRASFELD), Math.floor((PJ * 2) / GRASFELD)];
    const vorher = [feldPruefzahl(relief, cx, cz), feldPruefzahl(relief, cx + 1, cz)];
    const frei = { belegt: () => false } as unknown as Parameters<typeof grasImFeld>[1];
    expect(grasImFeld(relief, frei, cx, cz).length).toBeGreaterThan(0);
    for (let a = 0; a <= 7; a += 1) for (let b = 0; b <= 7; b += 1) field.dig(PI + a, PJ + b, 50);
    expect(feldPruefzahl(relief, cx, cz)).not.toBe(vorher[0]);
    expect(feldPruefzahl(relief, cx + 2, cz)).toBe(feldPruefzahl(welt.relief, cx + 2, cz));
    const inGrube = grasImFeld(relief, frei, cx, cz).filter((h) => relief.abbau!.stoff(h.x, h.z));
    expect(inGrube).toEqual([]);
  });
});

describe('Boden der Physik', () => {
  it('kommt ohne Feld wie bisher in Abschnitten von 4 m, mit Feld je Kachel und in der offenen auf 2 m', () => {
    const { source, relief, field } = aufbau();
    const [ix, iz] = [Math.floor(TX / 2), Math.floor(TZ / 2)];
    const alt = weltAbschnitte(welt).at(ix, iz);
    const neu = weltAbschnitte({ ...welt, relief });
    expect([...neu.live!.at(ix, iz), ...neu.at(ix, iz)]).toEqual(alt);
    const vorher = neu.live!.revision(ix, iz);
    source.set(field);
    expect(neu.live!.revision(ix, iz)).not.toBe(vorher);
    const erste = neu.live!.at(ix, iz);
    expect(erste.map((c) => (c.kind === 'heightfield' ? c.step : 0)).sort()).toEqual([2, 4, 4, 4]);
    field.dig(PI, PJ, 100);
    const zweite = neu.live!.at(ix, iz);
    expect(zweite.filter((c, k) => c !== erste[k])).toHaveLength(1);
  });
});

describe('Gestein und Grabeverbot', () => {
  it('jede Säule reicht mit fallenden Bändern bis zum Grund', () => {
    for (const [i, j] of [[0, 0], [PI, PJ], [100, 480], [-300, 200], [250, 500]] as const) {
      const h = toCm(welt.relief.y(i * 2, j * 2));
      const bands = HOME_STRATA.bands(i, j, h);
      let oben = h;
      for (const b of bands) {
        expect(b.bottom).toBeLessThan(oben);
        oben = b.bottom;
      }
      expect(oben).toBe(HEIGHT_MIN);
      expect(firmMaterial(bands, h)).toBe(1);
    }
  });

  it('sperrt Bauten, Wege und Wasser, nicht die freie Wiese', () => {
    const darf = digRefusal(welt.relief, [welt.kollision]);
    let frei = 0;
    for (let a = 0; a < 32; a += 1) for (let b = 0; b < 32; b += 1) if (darf(TX * 32 + a, TZ * 32 + b) === null) frei += 1;
    expect(frei).toBeGreaterThan(500);
    const block = welt.blocker[0]!;
    expect(darf(Math.round((block.x0 + block.x1) / 4), Math.round((block.z0 + block.z1) / 4))).not.toBeNull();
    let wasser = false;
    for (let i = -400; i < 400 && !wasser; i += 1) wasser = darf(i, 0) === 'water';
    expect(wasser).toBe(true);
    const { x, kante } = TRAUF_STELLEN.treppe;
    expect(darf(x / 2, Math.round((kante - 50) / 2))).toBe('path');
  });
  it('Kachel und Abschnitt passen zum Vertrag', () => expect(KACHEL).toBe(64));
});
