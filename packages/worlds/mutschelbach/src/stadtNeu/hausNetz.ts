/*
 * Sparsame Netze der Zeilenhäuser (`stadt=neu`): zwei Stockwerke, Satteldach, Fenster, Tür und Balken als flache Vierecke,
 * alles mit Eckfarben in einem Stoff. Ein Haus hat rund 100 Dreiecke; aus Kenney-Teilen waren es rund 2700. Rein, ohne
 * three und DOM.
 */
import type { Seite } from '../bau';
import type { ZeilenHaus } from './haeuser';

/** Höhe der Traufe und Höhe des Erdgeschosses in Metern. */
export const HAUS_TRAUFE = 6;
const UNTEN = 3;
/** So weit kragt das Obergeschoss vorn und hinten vor. */
const KRAG = 0.25;

export interface HausNetz {
  /** Ecken (x, y, z), je Dreieck neun Zahlen. */
  p: number[];
  /** Farbe je Ecke als `0xrrggbb` (sRGB). */
  c: number[];
}

type V = readonly [number, number, number];

const PUTZ = [0xf1e6cf, 0xe9d3b0, 0xf4eede, 0xdfe6d8, 0xf0d9c4];
const DACH = [0xb4553d, 0x9a4433, 0xc56a45, 0x7d5b4e, 0xa84b3c];
const SOCKEL = 0xcfc6b4;
const HOLZ = 0x6e4a30;
const GLAS = 0x5f7f96;
const LADEN = [0x4f7a4a, 0x8a3b32, 0x3f5f86];

/** Baut das Haus in Weltkoordinaten. `nr` wählt Farben und Dachhöhe. */
export function hausNetz(h: ZeilenHaus, nr: number, out: HausNetz = { p: [], c: [] }): HausNetz {
  const laengs = h.w >= h.d;
  const lang = laengs ? h.w : h.d;
  const tief = laengs ? h.d : h.w;
  /* Eigene Achsen: `u` entlang der Zeile, `v` quer dazu; bei Zeilen entlang z sind x und z vertauscht (Drehsinn beachten). */
  const punkt = (u: number, y: number, v: number): V => (laengs ? [h.cx + u, y, h.cz + v] : [h.cx - v, y, h.cz + u]);
  const viereck = (a: V, b: V, c: V, d: V, farbe: number) => {
    out.p.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i += 1) out.c.push(farbe);
  };
  const dreieck = (a: V, b: V, c: V, farbe: number) => {
    out.p.push(...a, ...b, ...c);
    out.c.push(farbe, farbe, farbe);
  };
  const L = lang / 2;
  const T = tief / 2;
  const putz = PUTZ[nr % PUTZ.length]!;
  const dach = DACH[(nr * 3) % DACH.length]!;
  const laden = LADEN[nr % LADEN.length]!;
  const vornSeite: Record<Seite, 1 | -1> = laengs ? { s: 1, n: -1, o: 1, w: -1 } : { w: 1, o: -1, s: 1, n: -1 };
  const vorn = vornSeite[h.front];
  const first = HAUS_TRAUFE + 2 + (nr % 3) * 0.4;

  /* Rechteck auf einer Längsfassade: `s` = Seite (+1 oder -1 in `v`), `a`/`b` entlang der Fassade von links nach rechts. */
  const fassade = (s: 1 | -1, abstand: number, a: number, b: number, y0: number, y1: number, farbe: number) =>
    viereck(punkt(s * a, y0, s * abstand), punkt(s * b, y0, s * abstand), punkt(s * b, y1, s * abstand), punkt(s * a, y1, s * abstand), farbe);
  const n = Math.max(2, Math.round(lang / 2.6));
  const feld = lang / n;
  for (const s of [1, -1] as const) {
    const O = T + KRAG;
    fassade(s, T, -L, L, 0, UNTEN, SOCKEL);
    fassade(s, O, -L, L, UNTEN, HAUS_TRAUFE, putz);
    // Unterseite der Auskragung.
    viereck(punkt(-s * L, UNTEN, s * T), punkt(s * L, UNTEN, s * T), punkt(s * L, UNTEN, s * O), punkt(-s * L, UNTEN, s * O), HOLZ);
    const vorne = O + 0.02;
    fassade(s, vorne, -L, L, UNTEN, UNTEN + 0.22, HOLZ);
    fassade(s, vorne, -L, L, HAUS_TRAUFE - 0.2, HAUS_TRAUFE, HOLZ);
    for (let i = 0; i <= n; i += 1) {
      const m = Math.max(-L, Math.min(L - 0.18, -L + i * feld - 0.09));
      fassade(s, vorne, m, m + 0.18, UNTEN + 0.22, HAUS_TRAUFE - 0.2, HOLZ);
    }
    for (let i = 0; i < n; i += 1) {
      const m = -L + (i + 0.5) * feld;
      if ((i + nr) % 3 === 2) {
        // Strebe quer durchs Gefach.
        const [a, b] = [m - feld / 2 + 0.09, m + feld / 2 - 0.09];
        const v = s * vorne;
        viereck(punkt(s * a, UNTEN + 0.22, v), punkt(s * (a + 0.22), UNTEN + 0.22, v), punkt(s * b, HAUS_TRAUFE - 0.2, v), punkt(s * (b - 0.22), HAUS_TRAUFE - 0.2, v), HOLZ);
      } else {
        fassade(s, vorne, m - 0.45, m + 0.45, 3.9, 5.1, GLAS);
      }
      const tuer = s === vorn && i === Math.floor(n / 2);
      if (tuer) fassade(s, T + 0.02, m - 0.6, m + 0.6, 0, 2.25, HOLZ);
      else {
        fassade(s, T + 0.02, m - 0.45, m + 0.45, 0.9, 2.2, GLAS);
        fassade(s, T + 0.03, m - 0.72, m - 0.45, 0.9, 2.2, laden);
        fassade(s, T + 0.03, m + 0.45, m + 0.72, 0.9, 2.2, laden);
      }
    }
    // Dachfläche mit Überstand an der Traufe.
    const R = O + 0.3;
    const traufe = HAUS_TRAUFE - 0.15;
    viereck(punkt(-s * L, traufe, s * R), punkt(s * L, traufe, s * R), punkt(s * L, first, 0), punkt(-s * L, first, 0), dach);
    // Giebelseite: Wände und Dreieck.
    viereck(punkt(s * L, 0, s * T), punkt(s * L, 0, -s * T), punkt(s * L, UNTEN, -s * T), punkt(s * L, UNTEN, s * T), SOCKEL);
    viereck(punkt(s * L, UNTEN, s * O), punkt(s * L, UNTEN, -s * O), punkt(s * L, HAUS_TRAUFE, -s * O), punkt(s * L, HAUS_TRAUFE, s * O), putz);
    dreieck(punkt(s * L, HAUS_TRAUFE, s * O), punkt(s * L, HAUS_TRAUFE, -s * O), punkt(s * L, first, 0), putz);
    // Auch die Schmalseite bekommt Balken und ein Fenster: Am Ende einer Zeile steht sie frei.
    const giebel = (v0: number, v1: number, y0: number, y1: number, farbe: number) => {
      const u = s * (L + 0.02);
      viereck(punkt(u, y0, s * v0), punkt(u, y0, s * v1), punkt(u, y1, s * v1), punkt(u, y1, s * v0), farbe);
    };
    giebel(-O, O, UNTEN, UNTEN + 0.22, HOLZ);
    giebel(-O, O, HAUS_TRAUFE - 0.2, HAUS_TRAUFE, HOLZ);
    giebel(-0.45, 0.45, 3.9, 5.1, GLAS);
  }
  if (nr % 2 === 0) {
    const [a, b, y0, y1] = [L * 0.45, L * 0.45 + 0.6, HAUS_TRAUFE + 0.6, first + 0.5];
    const v = 0.9;
    viereck(punkt(a, y0, v + 0.3), punkt(b, y0, v + 0.3), punkt(b, y1, v + 0.3), punkt(a, y1, v + 0.3), SOCKEL);
    viereck(punkt(b, y0, v - 0.3), punkt(a, y0, v - 0.3), punkt(a, y1, v - 0.3), punkt(b, y1, v - 0.3), SOCKEL);
    viereck(punkt(b, y0, v + 0.3), punkt(b, y0, v - 0.3), punkt(b, y1, v - 0.3), punkt(b, y1, v + 0.3), SOCKEL);
    viereck(punkt(a, y0, v - 0.3), punkt(a, y0, v + 0.3), punkt(a, y1, v + 0.3), punkt(a, y1, v - 0.3), SOCKEL);
    viereck(punkt(a, y1, v + 0.3), punkt(b, y1, v + 0.3), punkt(b, y1, v - 0.3), punkt(a, y1, v - 0.3), HOLZ);
  }
  return out;
}
