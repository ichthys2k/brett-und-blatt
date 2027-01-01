/*
 * Mittelalterliche Häuser aus einem Rezept (#2577, Testschalter `stadt=neu`): Gefache als Balkenlisten, dazu je Haus Maße,
 * Farben und Belegung. Aus demselben Rezept baut `bauen.ts` alle Detailstufen, und der Texturatlas wird aus denselben
 * Balkenlisten gemalt. Rein, ohne three und DOM.
 */

export interface HausRezept {
  seed: number;
  /** Breite (entlang der Gasse) und Tiefe des Steinsockels in Metern. */
  w: number;
  d: number;
  /** Fachwerkgeschosse über dem Sockel. */
  stock: number;
  /** Vorsprung je Geschoss zur Gasse in Metern. */
  vor: number;
  /** Steigung des Dachs (Höhe je halbe Breite). */
  neig: number;
  putz: string;
  laden: string;
  holz: string;
  /** Spalte der Tür an der Schauseite. */
  tuer: number;
  blumen: boolean;
  vorne: Gefach[][];
  hinten: Gefach[][];
  links: Gefach[][];
  rechts: Gefach[][];
}

/** Maße eines Gefachs, auf die die Balkenlisten bezogen sind (Meter). */
export const BW = 1.6;
export const BH = 2.6;
export const SOCKEL = 3;
const T = 0.17;

/** Balken als Strecke: x0, y0, x1, y1, Breite. */
export type Balken = readonly [number, number, number, number, number];
export interface GefachBild {
  balken: readonly Balken[];
  fenster?: { x0: number; x1: number; y0: number; y1: number };
}

const rahmen: Balken[] = [[0, T / 2, BW, T / 2, T], [0, BH - T / 2, BW, BH - T / 2, T], [T / 4, 0, T / 4, BH, T * 0.7], [BW - T / 4, 0, BW - T / 4, BH, T * 0.7]];
const BRUESTUNG = 0.95;
const STURZ = 2.05;
const fenster = { x0: 0.36, x1: 1.24, y0: BRUESTUNG, y1: STURZ };
const riegel: Balken[] = [[0, BRUESTUNG - 0.06, BW, BRUESTUNG - 0.06, 0.12], [0, STURZ + 0.06, BW, STURZ + 0.06, 0.12]];
const pfosten: Balken[] = [[0.3, 0, 0.3, BH, 0.12], [1.3, 0, 1.3, BH, 0.12]];

export const GEFACHE = {
  glatt: { balken: [...rahmen, [0, 1.45, BW, 1.45, 0.13], [BW / 2, 0, BW / 2, BH, 0.14]] },
  strebeL: { balken: [...rahmen, [0.16, 0.12, BW - 0.2, BH - 0.14, 0.15], [0, 1.45, BW, 1.45, 0.12]] },
  strebeR: { balken: [...rahmen, [BW - 0.16, 0.12, 0.2, BH - 0.14, 0.15], [0, 1.45, BW, 1.45, 0.12]] },
  // „Schwäbischer Mann“: Ständer mit Fußstreben und Kopfbändern.
  mann: { balken: [...rahmen, [BW / 2, 0, BW / 2, BH, 0.19], [0.14, 0.14, BW / 2, 1.6, 0.14], [BW - 0.14, 0.14, BW / 2, 1.6, 0.14], [BW / 2, 1.75, 0.16, BH - 0.14, 0.12], [BW / 2, 1.75, BW - 0.16, BH - 0.14, 0.12]] },
  fenster: { fenster, balken: [...rahmen, ...riegel, ...pfosten, [BW / 2, 0, BW / 2, BRUESTUNG, 0.11]] },
  kreuz: { fenster, balken: [...rahmen, ...riegel, ...pfosten, [0.34, 0.14, 1.26, 0.84, 0.1], [1.26, 0.14, 0.34, 0.84, 0.1]] },
} satisfies Record<string, GefachBild>;

export type Gefach = keyof typeof GEFACHE;

/** Balken des Giebeldreiecks, normiert: x von -1 bis 1, y von 0 bis 1. */
export const GIEBEL: readonly Balken[] = [[-1, 0.03, 1, 0.03, 0.07], [0, 0, 0, 1, 0.06], [-0.5, 0, -0.5, 0.5, 0.05], [0.5, 0, 0.5, 0.5, 0.05], [-0.56, 0.44, 0.56, 0.44, 0.06], [-0.93, 0.02, -0.5, 0.42, 0.05], [0.93, 0.02, 0.5, 0.42, 0.05], [0, 0.45, -0.28, 0.7, 0.04], [0, 0.45, 0.28, 0.7, 0.04]];

/** Fester Zufall je Haus (mulberry32). */
export function zufall(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PUTZ = ['#f6e7c1', '#f3d9b1', '#eec4a8', '#e9e4d2', '#d9e2cf', '#f0d08c', '#dfe3e6'];
const HOLZTON = ['#ffffff', '#d9c2ae', '#ffd9cc', '#c9d0c8'];
const LADEN = ['#3f6b4a', '#8a3a2c', '#2f5b78', '#a5742c'];

/** Rezept für eine Grundfläche; `etagen` wie beim alten Haus (1 = nur Sockel und Giebel). */
export function hausRezept(seed: number, w: number, d: number, etagen: 1 | 2): HausRezept {
  const r = zufall(seed);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
  // Ungerade Zahl an der Schauseite, damit die Tür in der Mitte sitzt.
  const nx = w > 7.5 || w / BW >= 4 ? 5 : 3;
  const nz = Math.max(3, Math.round(d / BW));
  const stock = etagen - 1;
  const seite = (n: number, fensterAnteil: number): Gefach[][] =>
    Array.from({ length: stock }, (_, s) =>
      Array.from({ length: n }, (_, i): Gefach => {
        if (i === 0 || i === n - 1) return r() < 0.6 ? (i === 0 ? 'strebeL' : 'strebeR') : 'mann';
        return r() < fensterAnteil ? (s === 0 && r() < 0.5 ? 'kreuz' : 'fenster') : 'glatt';
      }),
    );
  return {
    seed, w, d, stock,
    vor: 0.2 + r() * 0.1,
    // Breite Häuser bekommen ein flacheres Dach, sonst ragt der Giebel weit über die Nachbarn.
    neig: Math.min(0.95 + r() * 0.2, 7 / w),
    putz: pick(PUTZ), laden: pick(LADEN), holz: pick(HOLZTON),
    tuer: Math.floor(nx / 2),
    blumen: r() < 0.7,
    vorne: seite(nx, 0.85), hinten: seite(nx, 0.55), links: seite(nz, 0.45), rechts: seite(nz, 0.45),
  };
}
