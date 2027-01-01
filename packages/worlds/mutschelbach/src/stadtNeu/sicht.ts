/*
 * Sichtbarkeitstabelle der neuen Stadt (`stadt=neu`): Der Innenraum ist in Standzellen geteilt. Je Zelle steht fest,
 * welche Blöcke der Welt hinter Häusern und Mauern liegen; die werden nicht gezeichnet. Gerechnet wird aus den Teilen
 * der Welt selbst (Sehstrahlen von Augpunkten der Zelle zu Punkten auf der Oberseite des Blocks), je Zelle einmal beim
 * ersten Betreten und dann gemerkt. Von oben (Auge höher als `SIEB_AUGE_MAX`) und außerhalb der Mauer wird alles
 * gezeichnet. Rein, ohne three und DOM.
 */
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import type { WeltTeil } from '../spec';
import type { ZeilenHaus } from './haeuser';
import { HAUS_TRAUFE } from './hausNetz';
import { inMauer, STADT_INNEN } from './plan';
import { SPREUERHOF } from './spreuerhof';

/**
 * Augenhöhen über dem Boden, für die je eine Tabelle gilt (Ich-Ansicht, nah, gewöhnliche Kamera): Je tiefer das Auge,
 * desto mehr ist verdeckt. Höher als die letzte wird alles gezeichnet.
 */
export const SIEB_HOEHEN = [2.5, 4, 5.8] as const;
export const SIEB_AUGE_MAX = SIEB_HOEHEN[SIEB_HOEHEN.length - 1]!;
/** Kantenlänge einer Standzelle in Metern. */
export const SIEB_ZELLE = 4;
/** Verdecker: die Häuserzeilen, die Häuser der Brettgasse und die Mauern. */
const VERDECKER = /^(brettgasse-haeuser|gasthaus|viertel-wirtshaus-(mauer|tor)|stadtneu-(zeile|mauer))$/;

/** `[x0, y0, z0, x1, y1, z1]` */
export type Kasten = readonly [number, number, number, number, number, number];

/**
 * Verdeckende Kästen aus den Teilen der Welt: Hauskörper und Mauern, vom Dach nur ein schmaler Kern. Jeder Kasten steht
 * lückenlos auf dem Boden (Torstürze zählen nicht): Nur dann genügt es, Strahlen vom höchsten Auge zur Oberseite eines
 * Blocks zu prüfen, denn tiefere Augen und Punkte sind dann erst recht verdeckt.
 */
export function verdecker(teile: readonly WeltTeil[], haeuser: readonly ZeilenHaus[] = []): Kasten[] {
  const out: Kasten[] = [];
  for (const h of haeuser) {
    out.push([h.cx - h.w / 2, 0, h.cz - h.d / 2, h.cx + h.w / 2, HAUS_TRAUFE, h.cz + h.d / 2]);
    // Unter dem First liegt in der Mitte sicher Dach: ein Kern von halber Breite, 1,2 m hoch.
    out.push([h.cx - h.w / 4, 0, h.cz - h.d / 4, h.cx + h.w / 4, HAUS_TRAUFE + 1.2, h.cz + h.d / 4]);
  }
  for (const t of teile) {
    if (!VERDECKER.test(t.from)) continue;
    if (t.model !== 'wall-block' && t.model !== 'wall-wood-block' && t.model !== 'wall') continue;
    // Schräg Stehendes zählt nicht: Sein umschließendes Rechteck wäre viel größer als die Mauer.
    if ((t.rotY ?? 0) % 90 !== 0) continue;
    // Mauerstücke ohne Bodenkontakt (Sturz über einem Tor): Darunter sieht man durch.
    if (t.model === 'wall' && t.pos[1] > 0) continue;
    const { min, max } = placementBox(t);
    // Das Obergeschoss kragt 25 cm vor; gezählt wird nur, was über dem Erdgeschoss liegt.
    const e = t.model === 'wall-wood-block' ? 0.25 : 0;
    out.push([min[0] + e, 0, min[2] + e, max[0] - e, max[1], max[2] - e]);
    // Unter dem First liegt in der Mitte sicher Dach: ein Kern von halber Breite, 1,2 m hoch.
    if (t.model === 'wall-wood-block') {
      const [w, d] = [max[0] - min[0], max[2] - min[2]];
      const x = w < d ? w / 4 : 0.6;
      const z = d <= w ? d / 4 : 0.6;
      out.push([min[0] + x, 0, min[2] + z, max[0] - x, max[1] + 1.2, max[2] - z]);
    }
  }
  return out;
}

/** Schneidet die Strecke von `a` nach `b` den Kasten? */
function trifft(ax: number, ay: number, az: number, bx: number, by: number, bz: number, k: Kasten): boolean {
  let t0 = 0;
  let t1 = 1;
  const d = [bx - ax, by - ay, bz - az];
  const a = [ax, ay, az];
  for (let i = 0; i < 3; i += 1) {
    const v = d[i]!;
    const p = a[i]!;
    if (Math.abs(v) < 1e-9) {
      if (p < k[i]! || p > k[i + 3]!) return false;
      continue;
    }
    let u = (k[i]! - p) / v;
    let w = (k[i + 3]! - p) / v;
    if (u > w) [u, w] = [w, u];
    if (u > t0) t0 = u;
    if (w < t1) t1 = w;
    if (t0 > t1) return false;
  }
  return true;
}

/** Punkte entlang einer Spanne, höchstens `schritt` auseinander, Enden eingeschlossen. */
function reihe(a: number, b: number, schritt: number, hoechstens: number): number[] {
  const n = Math.min(hoechstens, Math.max(1, Math.ceil((b - a) / schritt)));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

export interface Zelle {
  i: number;
  k: number;
  /** Augenhöhe der Stufe in Metern. */
  h: number;
}

export const zellenName = (z: Zelle): string => `${z.i},${z.k},${z.h}`;

/** Die Standzelle zu einem Auge; `null`, wenn alles gezeichnet werden muss. */
export function zelleAn(x: number, y: number, z: number): Zelle | null {
  const v = STADT_INNEN;
  if (y > SIEB_AUGE_MAX || !inMauer(x, z)) return null;
  return { i: Math.floor((x - v.x0) / SIEB_ZELLE), k: Math.floor((z - v.z0) / SIEB_ZELLE), h: SIEB_HOEHEN.find((h) => y <= h)! };
}

export class Sichttabelle {
  private readonly zeilen = new Map<string, WeakMap<Kasten, boolean>>();
  private readonly kaesten: readonly Kasten[];

  constructor(teile: readonly WeltTeil[], haeuser: readonly ZeilenHaus[] = []) {
    this.kaesten = verdecker(teile, haeuser);
  }

  /** Ist der Block von jeder Stelle der Zelle aus verdeckt? */
  verdeckt(zelle: Zelle, block: Kasten): boolean {
    const key = zellenName(zelle);
    let zeile = this.zeilen.get(key);
    if (!zeile) this.zeilen.set(key, (zeile = new WeakMap()));
    let out = zeile.get(block);
    if (out === undefined) zeile.set(block, (out = this.rechne(zelle, block)));
    return out;
  }

  private rechne({ i, k, h }: Zelle, [x0, , z0, x1, y1, z1]: Kasten): boolean {
    const v = STADT_INNEN;
    const ax = v.x0 + i * SIEB_ZELLE;
    const az = v.z0 + k * SIEB_ZELLE;
    const bx = Math.min(v.x1, ax + SIEB_ZELLE);
    const bz = Math.min(v.z1, az + SIEB_ZELLE);
    // Was die Zelle berührt oder ihr nah ist, bleibt immer.
    if (x1 > ax - 3 && x0 < bx + 3 && z1 > az - 3 && z0 < bz + 3) return false;
    // Was selbst zum Block gehört, verdeckt ihn nicht (lieber zu viel zeichnen).
    // Nur was zwischen Zelle und Block liegen kann, muss geprüft werden.
    const [lx, hx, lz, hz] = [Math.min(ax, x0), Math.max(bx, x1), Math.min(az, z0), Math.max(bz, z1)];
    const davor = this.kaesten.filter((q) => q[3] >= lx && q[0] <= hx && q[5] >= lz && q[2] <= hz && !(q[0] < x1 + 0.1 && q[3] > x0 - 0.1 && q[2] < z1 + 0.1 && q[5] > z0 - 0.1));
    const augenX = reihe(ax, bx, 2, 2);
    const augenZ = reihe(az, bz, 2, 2);
    const zielX = reihe(x0, x1, 1.5, 16);
    const zielZ = reihe(z0, z1, 1.5, 16);
    let letzter: Kasten | undefined;
    for (const ex of augenX) {
      for (const ez of augenZ) {
        // Steckt der Augpunkt in einem Kasten (unter einem Überstand), zählt dieser nicht.
        const hier = davor.filter((q) => !(ex > q[0] && ex < q[3] && ez > q[2] && ez < q[5] && h > q[1] && h < q[4]));
        letzter = undefined;
        for (const tx of zielX) {
          for (const tz of zielZ) {
            if (letzter && trifft(ex, h, ez, tx, y1, tz, letzter)) continue;
            letzter = hier.find((q) => trifft(ex, h, ez, tx, y1, tz, q));
            if (!letzter) return false;
          }
        }
      }
    }
    return !this.durchSchlitz(ax, az, bx, bz, h, zielX, zielZ, y1, davor);
  }

  /*
   * Die Spreuerhofstraße ist schmaler als der Abstand der Augpunkte: Deshalb zusätzlich die Strahlen prüfen, die genau
   * durch ihre Mitte gehen. Ist einer frei, wird der Block gezeichnet.
   */
  private durchSchlitz(ax: number, az: number, bx: number, bz: number, h: number, zielX: readonly number[], zielZ: readonly number[], y: number, davor: readonly Kasten[]): boolean {
    const sz = (SPREUERHOF.z0 + SPREUERHOF.z1) / 2;
    for (const sx of [SPREUERHOF.mitte - 0.35, SPREUERHOF.mitte, SPREUERHOF.mitte + 0.35]) {
      for (const tx of zielX) {
        for (const tz of zielZ) {
          // Der Teil der Geraden vom Ziel durch den Schlitz, der hinter ihm in der Zelle liegt.
          let von = 1;
          let bis = 1e6;
          for (const [t, s, p, q] of [[tx, sx, ax, bx], [tz, sz, az, bz]] as const) {
            const d = s - t;
            if (Math.abs(d) < 1e-9) {
              if (s < p || s > q) bis = 0;
              continue;
            }
            const [m, n] = [(p - t) / d, (q - t) / d].sort((u, v) => u - v) as [number, number];
            von = Math.max(von, m);
            bis = Math.min(bis, n);
          }
          if (von > bis) continue;
          const mitte = (von + bis) / 2;
          const ex = tx + (sx - tx) * mitte;
          const ez = tz + (sz - tz) * mitte;
          if (!davor.some((q) => !(ex > q[0] && ex < q[3] && ez > q[2] && ez < q[5] && h < q[4]) && trifft(ex, h, ez, tx, y, tz, q))) return true;
        }
      }
    }
    return false;
  }
}
