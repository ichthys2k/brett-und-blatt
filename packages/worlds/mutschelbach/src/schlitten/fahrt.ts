/* Die Schlittenphysik in Bahnkoordinaten, in festen Schritten: gleiche Eingaben ergeben überall die gleiche Fahrt. */
import { BREITE, flaeche, punktBei, type Bahn } from './bahn';

export const TAKT = 1 / 60;
const G = 9.81;
export const START_S = 9;
/** So viele Meter vor dem Ende steht das Ziel. */
export const ZIEL_VOR_ENDE = 24;

export interface Lenkung {
  /** −1 links … 1 rechts. */
  seite: number;
  ducken: boolean;
  bremsen: boolean;
  sprung: boolean;
}

export interface Schlitten {
  s: number;
  d: number;
  /** Höhe in der Welt. */
  y: number;
  v: number;
  quer: number;
  vy: number;
  luft: boolean;
  /** Schritte seit dem Start. */
  takte: number;
  /** Zwischenzeiten in Sekunden (Viertel, Hälfte, drei Viertel). */
  zwischen: number[];
  ziel: number | null;
  /** Längster Flug in Sekunden und Zahl der Sprünge. */
  flug: number;
  weitesterFlug: number;
  /** Stöße (Bande, harte Landung); zählt hoch, damit die Anzeige wackeln kann. */
  stoesse: number;
}

export const startSchlitten = (bahn: Bahn, d = 0): Schlitten => ({
  s: START_S,
  d,
  y: flaeche(bahn, START_S, d).y,
  v: 3,
  quer: 0,
  vy: 0,
  luft: false,
  takte: 0,
  zwischen: [],
  ziel: null,
  flug: 0,
  weitesterFlug: 0,
  stoesse: 0,
});

export const zielS = (bahn: Bahn): number => bahn.laenge - ZIEL_VOR_ENDE;

/** Ein Schritt von `TAKT` Sekunden; ändert `f`. */
export function schritt(bahn: Bahn, f: Schlitten, l: Lenkung): void {
  const dt = TAKT;
  const im = f.ziel !== null;
  f.takte += 1;
  const p = punktBei(bahn, f.s);
  const gefaelle = (punktBei(bahn, f.s - 2).y - punktBei(bahn, f.s + 2).y) / 4;
  const unten = flaeche(bahn, f.s, f.d);
  const seite = im ? 0 : Math.max(-1, Math.min(1, l.seite));
  if (f.luft) {
    f.quer += seite * 4 * dt;
    f.v -= 0.0015 * f.v * f.v * dt;
  } else {
    const luft = l.ducken && !im ? 0.0028 : 0.0043;
    let a = G * gefaelle * 1.6 - 0.35 - luft * f.v * f.v;
    if (l.bremsen) a -= 7;
    // Anschieben, solange man langsam ist.
    if (f.v < 9) a += 2.5;
    // Lenken kostet etwas Schwung.
    a -= Math.abs(seite) * 0.012 * f.v;
    if (im) a = -9;
    f.v += a * dt;
    // Geduckt ist man schneller, lenkt aber schwerer.
    const griff = Math.min(1, f.v / 9) * (l.ducken ? 0.65 : 1);
    f.quer += (seite * 17 * griff - f.v * f.v * p.k - G * unten.quer - 3.2 * f.quer) * dt;
    if (l.sprung && !im) {
      f.vy += 4.5;
      f.luft = true;
    }
  }
  f.v = Math.max(im ? 0 : 2, Math.min(38, f.v));
  // Innen in der Kurve ist der Weg kürzer.
  f.s = Math.min(bahn.laenge - 1, f.s + (f.v / Math.max(0.6, 1 - f.d * p.k)) * dt);
  f.d += f.quer * dt;
  const wand = BREITE + 2.6;
  if (Math.abs(f.d) > wand) {
    f.d = Math.sign(f.d) * wand;
    if (Math.abs(f.quer) > 3) {
      f.v *= 0.9;
      f.stoesse += 1;
    }
    f.quer *= -0.35;
  }
  const boden = flaeche(bahn, f.s, f.d).y;
  const frei = f.y + f.vy * dt - G * 1.3 * dt * dt;
  if (frei > boden + 0.04 || (f.luft && f.vy > 0 && frei > boden)) {
    f.vy -= G * 1.3 * dt;
    f.y = frei;
    f.luft = true;
    f.flug += dt;
  } else {
    const steigung = Math.max(-25, Math.min(25, (boden - f.y) / dt));
    if (f.luft && steigung - f.vy > 9) {
      f.v *= 0.86;
      f.stoesse += 1;
    }
    if (f.flug > f.weitesterFlug) f.weitesterFlug = f.flug;
    f.flug = 0;
    f.luft = false;
    f.vy = steigung;
    f.y = boden;
  }
  if (!im) {
    const ende = zielS(bahn);
    const marke = START_S + ((ende - START_S) * (f.zwischen.length + 1)) / 4;
    if (f.zwischen.length < 3 && f.s >= marke) f.zwischen.push(f.takte * dt);
    if (f.s >= ende) f.ziel = f.takte * dt;
  }
}
