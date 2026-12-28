/*
 * Was man von der Fahrt sieht: Die Physik rechnet in festen Schritten, das Bild liegt dazwischen. Ohne Zwischenwerte
 * ruckelt der Schlitten bei 120 Bildern in der Sekunde in jedem zweiten Bild. Dazu die Rennkamera.
 */
import { flaeche, weltOrt, type Bahn } from './bahn';
import type { Schlitten } from './fahrt';

export type Sicht = Pick<Schlitten, 's' | 'd' | 'y' | 'quer' | 'v' | 'vy' | 'luft'>;

export const sicht = ({ s, d, y, quer, v, vy, luft }: Schlitten): Sicht => ({ s, d, y, quer, v, vy, luft });

/** Zwischen zwei Physikschritten; `t` von 0 (vorher) bis 1 (jetzt). */
export function dazwischen(a: Sicht, b: Sicht, t: number): Sicht {
  const m = (p: number, q: number): number => p + (q - p) * t;
  return { s: m(a.s, b.s), d: m(a.d, b.d), y: m(a.y, b.y), quer: m(a.quer, b.quer), v: m(a.v, b.v), vy: m(a.vy, b.vy), luft: b.luft };
}

/** Die nachgeführten Werte der Kamera; alles andere folgt dem Schlitten unmittelbar. */
export interface Kamera {
  s: number;
  d: number;
  v: number;
  y: number;
  /** Höhe über dem Schlitten. */
  hoch: number;
  /** Höhe des Blickziels über dem Schlitten. */
  blick: number;
}

export interface Blick {
  kamera: Kamera;
  pos: [number, number, number];
  ziel: [number, number, number];
}

/**
 * Tief hinter dem Schlitten, mit dem Tempo etwas weiter weg. Geglättet werden nur Abstände zum Schlitten, nicht der
 * Ort in der Welt: So zittert er nicht, wenn die Bilder ungleich lang sind. `alt` ist `null` im ersten Bild.
 */
export function rennKamera(bahn: Bahn, alt: Kamera | null, f: Sicht, dt: number): Blick {
  // Nach einem Sprung in der Lage (Neustart) gleich richtig stehen.
  const k = alt && Math.abs(alt.s - f.s) < 20 ? alt : null;
  const zu = (von: number | undefined, nach: number, rate: number): number => (von === undefined ? nach : von + (nach - von) * (1 - Math.exp(-rate * dt)));
  const v = zu(k?.v, f.v, 3);
  const d = zu(k?.d, f.d, 8);
  // Am Start steht sie weiter zurück und rückt beim Anfahren heran.
  const weg = 7 + v / 9 + 6 * Math.max(0, Math.min(1, (15 - f.s) / 6));
  const hinten = f.s - weg;
  const y = zu(k?.y, f.y, 12);
  const hoch = zu(k?.hoch, Math.max(flaeche(bahn, hinten, d * 0.55).y + 1.6 - f.y, 2.6), 5);
  // Schanzenkanten und Wände springen: nur langsam mitnehmen.
  const blick = zu(k?.blick, 0.2 + (flaeche(bahn, f.s + 9, d * 0.4).y - flaeche(bahn, f.s, d).y) * 0.7, 5);
  // Vor dem Anfang der Bahn geradeaus weiter zurück.
  const genau = (s: number, quer: number): [number, number] => {
    const [x, z] = weltOrt(bahn, s, quer);
    if (s >= 0) return [x, z];
    const [x1, z1] = weltOrt(bahn, 3, quer);
    const [x0, z0] = weltOrt(bahn, 0, quer);
    return [x + ((x1 - x0) * s) / 3, z + ((z1 - z0) * s) / 3];
  };
  // Die Mittellinie hat alle 3 m eine Ecke: über diese Länge mitteln, sonst zuckt die Blickrichtung.
  const ort = (s: number, quer: number): [number, number] => {
    const [a, b, c] = [genau(s - 1.5, quer), genau(s, quer), genau(s + 1.5, quer)];
    return [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
  };
  const [x, z] = ort(hinten, d * 0.55);
  const [zx, zz] = ort(f.s + 9, d * 0.4);
  return { kamera: { s: f.s, d, v, y, hoch, blick }, pos: [x, y + hoch, z], ziel: [zx, y + blick, zz] };
}
