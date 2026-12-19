/*
 * Jahreszeiten für Klötzchenland (Welten-Ausbau 3.H): reine Funktionen ohne three, React und DOM. Die Jahreszeit folgt dem
 * Datum (UTC, Nordhalbkugel); alle im Raum sehen sie ohne Netzverkehr gleich, weil sie nur von der Uhr abhängt (für das
 * Wetter von der gemeinsamen Wetteruhr der Raumleitung, `WetterSync`). Sie verändert nie die Welt (keine Deltas, keine
 * Blockänderung): nur Tönung von Gras und Laub, ein Hauch Himmelsfarbe und die Gewichtung des Wetters. Nie dunkler als 0,9,
 * kein Blitz, keine Saisonmusik in Playlists (Musikregel). Standardmäßig an; ausschaltbar in den Welt-Einstellungen
 * (`?jahreszeiten=0` oder gespeichert `0` unter `brett-und-blatt:jahreszeiten`).
 */

export type Jahreszeit = 'fruehling' | 'sommer' | 'herbst' | 'winter';

export const JAHRESZEITEN: readonly Jahreszeit[] = ['fruehling', 'sommer', 'herbst', 'winter'];

export const JAHRESZEIT_NAMEN: Readonly<Record<Jahreszeit, string>> = {
  fruehling: 'Frühling',
  sommer: 'Sommer',
  herbst: 'Herbst',
  winter: 'Winter',
};

const DAY_MS = 86_400_000;

/** Eine gültige Uhrzeit in Millisekunden (Unix-Zeit): endlich und nicht absurd groß. */
export function isJahreszeitUhr(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e14;
}

/** Tag im Jahr 0..365 (UTC, 1. Januar = 0) mit Nachkommastellen für die Tageszeit. */
export function tagImJahr(ms: number): number {
  const d = new Date(ms);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return (ms - start) / DAY_MS;
}

/** Meteorologischer Beginn je Monat: Frühling 1.3., Sommer 1.6., Herbst 1.9., Winter 1.12. (Nordhalbkugel). */
export function jahreszeitAt(ms: number): Jahreszeit {
  if (!isJahreszeitUhr(ms)) return 'sommer';
  const m = new Date(ms).getUTCMonth(); // 0 = Januar
  if (m >= 2 && m <= 4) return 'fruehling';
  if (m >= 5 && m <= 7) return 'sommer';
  if (m >= 8 && m <= 10) return 'herbst';
  return 'winter';
}

export interface JahreszeitStimmung {
  /** Die Jahreszeit nach dem Datum (für Anzeige und Wettergewichtung). */
  jahreszeit: Jahreszeit;
  /** Faktor je Farbkanal auf grüne Texel (Gras, Laub); 1,1,1 = unverändert. */
  gruen: readonly [number, number, number];
  /** Anteil 0..1, zu dem grüne, nach oben zeigende Flächen zu Schneeweiß werden (nur Tönung, nichts liegt wirklich dort). */
  weiss: number;
  /** Himmelsfarbe, zu der die Himmels- und Nebelfarbe leicht übergeblendet wird, und der Anteil dafür (höchstens 0,15). */
  himmel: string;
  himmelAnteil: number;
  /** Faktor auf die Tageshelligkeit; nie unter 0,9. */
  hell: number;
}

interface Schluessel {
  /** Tag im Jahr der Mitte der Jahreszeit. */
  tag: number;
  gruen: readonly [number, number, number];
  weiss: number;
  himmel: readonly [number, number, number];
  himmelAnteil: number;
  hell: number;
}

/** Mitte jeder Jahreszeit (20.4., 22.7., 22.10., 20.1.); dazwischen stetig überblendet. */
const SCHLUESSEL: readonly Schluessel[] = [
  { tag: 19, gruen: [0.86, 0.96, 1.06], weiss: 0.5, himmel: [0xd6, 0xe4, 0xf2], himmelAnteil: 0.14, hell: 0.92 },
  { tag: 110, gruen: [0.96, 1.1, 0.9], weiss: 0, himmel: [0xd2, 0xf0, 0xff], himmelAnteil: 0.1, hell: 1 },
  { tag: 202, gruen: [1.02, 1.0, 0.92], weiss: 0, himmel: [0xbf, 0xe3, 0xff], himmelAnteil: 0.06, hell: 1 },
  { tag: 294, gruen: [1.6, 0.92, 0.45], weiss: 0, himmel: [0xf3, 0xd9, 0xb8], himmelAnteil: 0.12, hell: 0.96 },
  { tag: 19 + 365, gruen: [0.86, 0.96, 1.06], weiss: 0.5, himmel: [0xd6, 0xe4, 0xf2], himmelAnteil: 0.14, hell: 0.92 },
];

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const hex = (rgb: readonly number[]): string => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

/** Tönung zu einem Zeitpunkt; stetig übers Jahr (kein Sprung am Monatswechsel). Ungültige Zeit ergibt den Sommer. */
export function jahreszeitStimmung(ms: number): JahreszeitStimmung {
  const jahreszeit = jahreszeitAt(ms);
  const t = isJahreszeitUhr(ms) ? tagImJahr(ms) : 202;
  // Vor dem ersten Schlüssel gehört der Tag zum Winter des Vorjahres (Schlüssel + 365 am Ende).
  const day = t < SCHLUESSEL[0]!.tag ? t + 365 : t;
  let i = 0;
  while (i < SCHLUESSEL.length - 2 && day >= SCHLUESSEL[i + 1]!.tag) i += 1;
  const a = SCHLUESSEL[i]!;
  const b = SCHLUESSEL[i + 1]!;
  const k = smooth((day - a.tag) / (b.tag - a.tag));
  return {
    jahreszeit,
    gruen: [lerp(a.gruen[0], b.gruen[0], k), lerp(a.gruen[1], b.gruen[1], k), lerp(a.gruen[2], b.gruen[2], k)],
    weiss: lerp(a.weiss, b.weiss, k),
    himmel: hex([lerp(a.himmel[0], b.himmel[0], k), lerp(a.himmel[1], b.himmel[1], k), lerp(a.himmel[2], b.himmel[2], k)]),
    himmelAnteil: lerp(a.himmelAnteil, b.himmelAnteil, k),
    hell: lerp(a.hell, b.hell, k),
  };
}

/** Keine Tönung: Schalter aus. */
export const KEINE_STIMMUNG: Readonly<JahreszeitStimmung> = { jahreszeit: 'sommer', gruen: [1, 1, 1], weiss: 0, himmel: '#cde9fb', himmelAnteil: 0, hell: 1 };

/** Blendet die Himmels- oder Nebelfarbe `farbe` (`#rrggbb`) um den Hauch der Jahreszeit; mit Anteil 0 unverändert. */
export function himmelMitJahreszeit(farbe: string, s: Pick<JahreszeitStimmung, 'himmel' | 'himmelAnteil'>): string {
  const m = /^#([0-9a-f]{6})$/i.exec(farbe);
  const t = /^#([0-9a-f]{6})$/i.exec(s.himmel);
  if (!m || !t || s.himmelAnteil <= 0) return farbe;
  const rgb = (h: string): number[] => [0, 2, 4].map((o) => parseInt(h.slice(o, o + 2), 16));
  const a = rgb(m[1]!);
  const b = rgb(t[1]!);
  return hex(a.map((v, n) => lerp(v, b[n]!, Math.min(0.15, s.himmelAnteil))));
}

/** Gewichtung des Wetters einer Lage je Jahreszeit: Anteil klar, bewölkt; der Rest ist Regen bzw. Schnee. */
export const JAHRESZEIT_WETTER: Readonly<Record<Jahreszeit, { klar: number; bewoelkt: number }>> = {
  fruehling: { klar: 0.38, bewoelkt: 0.3 },
  sommer: { klar: 0.56, bewoelkt: 0.26 },
  herbst: { klar: 0.3, bewoelkt: 0.34 },
  winter: { klar: 0.3, bewoelkt: 0.3 },
};

/** Jahreszeiten sind standardmäßig an; aus mit `?jahreszeiten=0` (Adresse oder Hash) oder gespeichert `0`/`aus` unter `brett-und-blatt:jahreszeiten`. */
export const JAHRESZEITEN_SWITCH_KEY = 'brett-und-blatt:jahreszeiten';

export function jahreszeitenEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('jahreszeiten');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return !(v === '0' || v === 'aus');
}
