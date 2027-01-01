import { describe, expect, it } from 'vitest';
import { SPAWN } from '../src/spec';
import { SPIELORTE } from '../src/spielorte';
import { mitSpielorten } from '../src/spielorte/welt';
import { holeSpielWelt } from '../src/welt';
import { Kollision } from '../src/kollision';
import { PLAETZE, type Rechteck } from '../src/stadtNeu/frei';
import { inMauer, NEUE_TORE, QUARTIERE, WEG_BREIT, WEGE } from '../src/stadtNeu/plan';
import { mitNeuerStadt } from '../src/stadtNeu/viertel';
import { WUNSCH_HAEUSER } from '../src/stadtNeu/wunsch';

const welt = mitNeuerStadt(mitSpielorten(holeSpielWelt(), SPIELORTE), true);
const RASTER = 0.3;
const [X0, Z0, NX, NZ] = [-135, -130, Math.round(320 / RASTER), Math.round(260 / RASTER)];

/** Flutet das Raster vom Start aus; zurück kommen die Prüfung eines Ziels und die größte abgeschnittene Fläche. */
function laufen(kollision: Kollision): { da: (x: number, z: number) => boolean; tasche: number } {
  const da = new Uint8Array((NX + 1) * (NZ + 1));
  const frei = (i: number, k: number) => {
    const [x, z] = [X0 + i * RASTER, Z0 + k * RASTER];
    return !kollision.blockedAt(x, z, 0.4, welt.relief.y(x, z) + 0.5);
  };
  const flut = (i: number, k: number, marke: number): number => {
    let n = 0;
    const offen: [number, number][] = [[i, k]];
    da[k * (NX + 1) + i] = marke;
    while (offen.length) {
      const [a, b] = offen.pop()!;
      n += 1;
      for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]] as const) {
        if (c < 0 || d < 0 || c > NX || d > NZ || da[d * (NX + 1) + c] || !frei(c, d)) continue;
        da[d * (NX + 1) + c] = marke;
        offen.push([c, d]);
      }
    }
    return n * RASTER * RASTER;
  };
  flut(Math.round((SPAWN[0] - X0) / RASTER), Math.round((SPAWN[1] - Z0) / RASTER), 1);
  let tasche = 0;
  for (let k = 0; k <= NZ; k += 1) for (let i = 0; i <= NX; i += 1) if (!da[k * (NX + 1) + i] && inMauer(X0 + i * RASTER, Z0 + k * RASTER) && frei(i, k)) tasche = Math.max(tasche, flut(i, k, 2));
  return {
    da: (x, z) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => da[(Math.round((z - Z0) / RASTER) + b) * (NX + 1) + Math.round((x - X0) / RASTER) + a] === 1)),
    tasche,
  };
}

const ziele: [string, number, number][] = [
  ...QUARTIERE.flatMap((q) => [[q.id, ...q.ziel], [`${q.id}-ankunft`, ...q.ankunft]] as [string, number, number][]),
  ...NEUE_TORE.flatMap((t) => {
    const [dx, dz] = { n: [0, -6], s: [0, 6], o: [6, 0], w: [-6, 0] }[t.seite] as [number, number];
    return [[`${t.id}-aussen`, t.x + dx, t.z + dz], [`${t.id}-innen`, t.x - dx, t.z - dz]] as [string, number, number][];
  }),
  ['kuppe', 56, -74],
];

const trifft = (a: Rechteck, b: Rechteck, p = 0) => a.x0 - p < b.x1 && a.x1 + p > b.x0 && a.z0 - p < b.z1 && a.z1 + p > b.z0;
const haus = (h: (typeof WUNSCH_HAEUSER)[number]): Rechteck => ({ x0: h.cx - h.w / 2, z0: h.cz - h.d / 2, x1: h.cx + h.w / 2, z1: h.cz + h.d / 2 });

describe('Stadt neu: Begrünung und Wege', () => {
  const gruen = welt.blocker.filter((b) => b.from.startsWith('stadtneu-gruen'));

  it('jedes Viertel hat etwas bekommen', () => {
    for (const id of ['spielgaerten', 'brettgasse', 'kirchberg', 'gelehrte', 'tor', 'abenteuer']) expect(welt.teile.filter((t) => t.from === `stadtneu-gruen-${id}`).length, id).toBeGreaterThan(20);
  });

  it('nichts davon steht auf Wegen oder den Plätzen für Gemeinschaftsdinge', () => {
    const wege = WEGE.flatMap((weg) => weg.slice(1).map((b, i): Rechteck => {
      const a = weg[i]!;
      const h = WEG_BREIT / 2;
      return { x0: Math.min(a[0], b[0]) - h, z0: Math.min(a[1], b[1]) - h, x1: Math.max(a[0], b[0]) + h, z1: Math.max(a[1], b[1]) + h };
    }));
    expect(gruen.filter((q) => [...wege, ...PLAETZE].some((r) => trifft(q, r)))).toEqual([]);
  });

  it('alle Tore, Viertel und die Kuppe sind zu Fuß erreichbar, und es gibt keine abgeschnittenen Ecken', () => {
    const { da, tasche } = laufen(welt.kollision);
    expect(ziele.filter(([, x, z]) => !da(x, z)).map(([id]) => id)).toEqual([]);
    expect(tasche).toBeLessThan(3);
  });

  it('die gewünschten Häuser lassen Abstand, Türen und Wege frei', () => {
    expect(WUNSCH_HAEUSER.length).toBeLessThanOrEqual(60);
    const flaechen = WUNSCH_HAEUSER.map(haus);
    /* Die Wunschhäuser stehen inzwischen selbst in der Welt; geprüft wird jedes gegen alles andere. */
    const eigen = (from?: string) => from?.startsWith('stadtneu-wunsch-') ?? false;
    const stehen = [...welt.zeilenHaeuser!.filter((h) => !eigen(h.from)).map((h) => haus(h)), ...welt.blocker.filter((b) => !eigen(b.from))];
    for (const [i, f] of flaechen.entries()) {
      expect([...stehen, ...flaechen.filter((_, k) => k !== i), ...PLAETZE].filter((r) => trifft(f, r, 1)), JSON.stringify(WUNSCH_HAEUSER[i])).toEqual([]);
    }
    const mit = new Kollision([...welt.blocker, ...flaechen.map((f) => ({ ...f, y0: 0, y1: 6, from: 'wunsch' }))]);
    const { da, tasche } = laufen(mit);
    expect(ziele.filter(([, x, z]) => !da(x, z)).map(([id]) => id)).toEqual([]);
    expect(tasche).toBeLessThan(3);
  });

  it('die Kamera bleibt vor dem Torsturz, die Figur geht darunter durch', () => {
    for (const t of NEUE_TORE) {
      expect(welt.kollision.blockedAt(t.x, t.z, 0.2, 5), t.id).toBe(true);
      expect(welt.kollision.blockedAt(t.x, t.z, 0.4, 0.5), t.id).toBe(false);
    }
  });
});
