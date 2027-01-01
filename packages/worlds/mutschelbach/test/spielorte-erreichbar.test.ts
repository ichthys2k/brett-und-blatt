/*
 * Spielorte zu Fuß und mit dem Pferd: Wegsuche auf einem 1-m-Raster vom Start bis in Reichweite des Tisches, mit Blockern,
 * Wasser, Steigung und Weltgrenze wie `pferdUmgebung` in `ui/WorldStage.tsx` und `pferd/reiten.ts` (die Physik zu Fuß nur
 * angenähert). Nur Orte bis 1,5 km um den Start, damit der Test kurz bleibt.
 */
import { describe, expect, it } from 'vitest';
import { baueBiome } from '../src/biome';
import { BIOME } from '../src/biome/index';
import { FernKacheln, fernOrte } from '../src/fernKacheln';
import { baueNebenTore } from '../src/nebenwelt/tore';
import { Kollision } from '../src/kollision';
import { inKartenOrt } from '../src/kartenorte';
import { imTor } from '../src/golf/park';
import { imSchoenberg } from '../src/schoenberg/plan';
import { imBaustein, imSeeBau } from '../src/ui/stage/constants';
import { marbachBlocker, GESTUET } from '../src/pferd/marbach';
import { standHoehe } from '../src/bruecke';
import { begrenze, WELT_GRENZE } from '../src/geo/ferne';
import { WASSER_Y } from '../src/geo/hoehe';
import { SPAWN, WELT_SUED } from '../src/spec';
import { spielorteAn } from '../src/spielorte';
import { mitSpielorten, tischMitte } from '../src/spielorte/welt';
import { mitNeuerStadt } from '../src/stadtNeu/viertel';
import { STADT_NEU } from '../src/stadtNeu/an';
import { holeSpielWelt, mitBlockern } from '../src/welt';
import { ABSCHNITT } from '../src/physik';

describe('Spielorte sind vom Start aus erreichbar', () => {
  const s = holeSpielWelt();
  const m = mitBlockern(s, [...s.blocker, ...marbachBlocker(s.relief.y)]);
  const orte = spielorteAn('', STADT_NEU);
  const welt = mitNeuerStadt(mitSpielorten(m, orte), STADT_NEU);
  const tore = baueNebenTore(welt);
  const nahe = baueBiome(welt, BIOME), ferne = fernOrte(welt);
  const amTor = (x: number, z: number) => tore.tore.some((t) => Math.hypot(t.x - x, t.z - z) < 14);
  const bio = new Kollision([...nahe.blocker.filter((b) => !amTor((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)), ...ferne.blocker, ...tore.blocker]);
  const fern = new FernKacheln(welt, []);
  const fk = new Map<object, Kollision>();
  const boden = (x: number, z: number) => standHoehe(welt.relief, x, z);
  const wer = (x: number, z: number, radius: number, unten: number): string => {
    const y = unten + radius;
    if (welt.kollision.blockedAt(x, z, radius, y)) return 'welt';
    if (bio.blockedAt(x, z, radius, y)) return 'biom';
    if (inKartenOrt(x, z, unten + radius, radius)) return 'karte';
    if (imBaustein(x, z, unten)) return 'parcours';
    if (imTor(x, z, unten)) return 'golftor';
    if (imSeeBau(x, z, unten)) return 'see';
    if (imSchoenberg(x, z, unten + radius, welt.relief, radius)) return 'schoenberg';
    const f = fern.at(Math.floor(x / ABSCHNITT), Math.floor(z / ABSCHNITT));
    if (!f) return '';
    let k = fk.get(f);
    if (!k) fk.set(f, (k = new Kollision(f.blocker)));
    return k.blockedAt(x, z, radius, y) ? 'fern' : '';
  };
  const drin = (x: number, z: number) => {
    const [a, b] = begrenze(x, z);
    return a === x && b === z && Math.abs(x) <= WELT_GRENZE && z >= -WELT_GRENZE && z <= WELT_SUED - 20;
  };
  const modus = { fuss: { r: 0.35, stufe: 0.5, auf: 1.1, ab: -9, tief: 1.2 }, pferd: { r: 0.45, stufe: 0.35, auf: 0.8, ab: -1.1, tief: 1 } };
  const R = 1;
  const heights = new Map<string, number>();
  const H = (i: number, k: number) => {
    const key = `${i},${k}`;
    let h = heights.get(key);
    if (h === undefined) heights.set(key, (h = boden(i * R, k * R)));
    return h;
  };
  const erreicht = (ziel: { x: number; z: number }, weite: number, md: keyof typeof modus): boolean => {
    const start = SPAWN;
    const p = modus[md];
    const { x: tx, z: tz } = ziel;
    const heap: [number, number, number][] = [];
    const push = (e: [number, number, number]) => {
      heap.push(e);
      let i = heap.length - 1;
      while (i > 0) { const j = (i - 1) >> 1; if (heap[j]![0] <= heap[i]![0]) break; [heap[i], heap[j]] = [heap[j]!, heap[i]!]; i = j; }
    };
    const pop = () => {
      const top = heap[0]!, last = heap.pop()!;
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1]![0] < heap[j]![0]) j++; if (heap[i]![0] <= heap[j]![0]) break; [heap[i], heap[j]] = [heap[j]!, heap[i]!]; i = j; } }
      return top;
    };
    const seen = new Set<string>();
    const s0: [number, number] = [Math.round(start[0] / R), Math.round(start[1] / R)];
    seen.add(s0.join());
    push([0, s0[0], s0[1]]);
    while (heap.length && seen.size < 200_000) {
      const [, i, k] = pop();
      const d = Math.hypot(i * R - tx, k * R - tz);
      if (d <= weite) return true;
      const h = H(i, k);
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const a = i + di, b = k + dk, key = `${a},${b}`;
        if (seen.has(key)) continue;
        const x = a * R, z = b * R;
        const l = Math.hypot(di, dk) * R;
        const nh = H(a, b);
        const st = (nh - h) / l;
        if (st > p.auf || st < p.ab) continue;
        if (!drin(x, z) || WASSER_Y - nh > p.tief) continue;
        if (wer(x, z, p.r, nh + p.stufe) || wer(x - di * R / 2, z - dk * R / 2, p.r, (nh + h) / 2 + p.stufe)) continue;
        seen.add(key);
        push([Math.hypot(x - tx, z - tz), a, b]);
      }
    }
    return false;
  };
  for (const ort of orte) {
    const t = tischMitte(ort);
    if (Math.hypot(t.x - SPAWN[0], t.z - SPAWN[1]) > 1500) continue;
    it(ort.name, () => {
      expect(erreicht(t, ort.reichweite, 'fuss'), 'zu Fuß').toBe(true);
      // Das Pferd hält davor, man steigt ab.
      expect(erreicht(t, 8, 'pferd'), 'mit dem Pferd').toBe(true);
    });
  }
});
