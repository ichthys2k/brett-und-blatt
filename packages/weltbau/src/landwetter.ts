/*
 * Eigenes Wetter je Landschaft (#2438): Jedes Land würfelt seine Lage aus der Uhr, alle Geräte sehen dasselbe, ohne
 * Netzverkehr. Es gilt nur, solange im Welt-Editor keine Stimmung festgelegt ist. Kein Gewitter, kein Blitz. Rein.
 */
import type { WetterStaerke } from './atmosphaere';
import { landschaftsAnteil, type Landschaft } from './landschaft';

/** Wahrscheinlichkeiten je Wetterlage (Summe höchstens 1); `winterSchnee` ersetzt von Dezember bis Februar den Regen. */
export interface LandWetter {
  regen?: number;
  schnee?: number;
  nebel?: number;
  sand?: number;
  winterSchnee?: number;
  /** Warmes Land: Hier schneit es nie, auch nicht vom Nachbarn oder von der Stadt herüber. */
  nieSchnee?: boolean;
}

export const WETTERLAGE_MS = 6 * 60 * 1000;
/** Anteil einer Lage, in dem sie an jedem Ende ein- und ausblendet. */
const BLENDE = 0.16;

function wurf(id: string, lage: number): number {
  let h = 0x811c9dc5;
  for (const c of `${id}#${lage}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Wetter eines Landes zu einem Zeitpunkt. */
export function landWetter(id: string, w: LandWetter, ms: number): WetterStaerke {
  const aus: WetterStaerke = { wolken: 0, regen: 0, schnee: 0, nebel: 0, sand: 0 };
  const lage = Math.floor(ms / WETTERLAGE_MS);
  const f = ms / WETTERLAGE_MS - lage;
  const t = Math.min(1, Math.min(f, 1 - f) / BLENDE);
  const staerke = t * t * (3 - 2 * t);
  const monat = new Date(ms).getUTCMonth();
  const winter = w.winterSchnee !== undefined && (monat === 11 || monat <= 1);
  let r = wurf(id, lage);
  for (const [art, p] of [['regen', winter ? 0 : w.regen], ['schnee', winter ? w.winterSchnee : w.schnee], ['nebel', w.nebel], ['sand', w.sand]] as const) {
    if (p === undefined) continue;
    if (r < p) {
      aus[art] = staerke;
      aus.wolken = staerke * (art === 'sand' ? 0 : art === 'nebel' ? 0.3 : 0.8);
      break;
    }
    r -= p;
  }
  return aus;
}

/**
 * Wie viel Schnee am Ort liegen und fallen darf (0…1): im Gebiet eines warmen Landes gar keiner, in der äußeren Hälfte
 * seines Mischrands blendet er ein. Rein.
 */
export function schneeErlaubt(landschaften: readonly Landschaft[], x: number, z: number): number {
  const warm = landschaften.reduce((m, l) => (l.wetter?.nieSchnee ? Math.max(m, landschaftsAnteil(l, x, z)) : m), 0);
  return Math.max(0, 1 - 2 * warm);
}

/** Das Landeswetter am Ort: nach dem Anteil der Landschaften gemischt, außerhalb gilt `grund` (die Stadt). */
export function landWetterAm(landschaften: readonly Landschaft[], grund: LandWetter | undefined, x: number, z: number, ms: number): WetterStaerke {
  const teile = landschaften.map((l) => [l, landschaftsAnteil(l, x, z)] as const).filter(([, a]) => a > 0);
  const summe = teile.reduce((s, [, a]) => s + a, 0);
  const teiler = Math.max(1, summe);
  const aus: WetterStaerke = { wolken: 0, regen: 0, schnee: 0, nebel: 0, sand: 0 };
  const dazu = (w: WetterStaerke, k: number) => {
    for (const art of ['wolken', 'regen', 'schnee', 'nebel', 'sand'] as const) aus[art] += w[art] * k;
  };
  for (const [l, a] of teile) if (l.wetter) dazu(landWetter(l.id, l.wetter, ms), a / teiler);
  if (grund && summe < 1) dazu(landWetter('grund', grund, ms), 1 - summe);
  aus.schnee *= schneeErlaubt(landschaften, x, z);
  return aus;
}

/** Wind am Ort: Richtung (Bogenmaß in der x-z-Ebene) und Stärke 0…1 mit Böen. */
export interface Wind {
  richtung: number;
  staerke: number;
}

/** Wind aus Uhr und Wetter, auf allen Geräten gleich: Nebel ist fast still, Regen und Sand treiben kräftig. Rein. */
export function windAm(w: WetterStaerke, ms: number): Wind {
  const s = ms / 1000;
  const boee = Math.max(0, Math.sin(s * 0.23) + Math.sin(s * 0.101 + 1.7) + Math.sin(s * 0.057 + 4.1) - 0.6) / 2.4;
  const grund = 0.22 + 0.25 * w.wolken + 0.3 * w.regen + 0.5 * w.sand - 0.1 * w.schnee - 0.18 * w.nebel;
  return { richtung: 0.6 + 0.7 * Math.sin(s / 137) + 0.25 * Math.sin(s / 41), staerke: Math.min(1, Math.max(0.05, grund) * (0.65 + 1.4 * boee)) };
}

const LEUCHT_MS = 24_000;

/**
 * Fernes Wetterleuchten: in manchen Zeitfenstern zwei weiche Aufhellungen hinter dem Horizont, nie ein Blitz über das Bild.
 * Aus der Uhr gewürfelt, auf allen Geräten gleich. `richtung` ist ein Winkel in der x-z-Ebene. Rein.
 */
export function wetterleuchten(ms: number): { staerke: number; richtung: number } {
  const fenster = Math.floor(ms / LEUCHT_MS);
  const richtung = wurf('leuchten-ort', fenster) * Math.PI * 2;
  if (wurf('leuchten', fenster) > 0.55) return { staerke: 0, richtung };
  const t = (ms - fenster * LEUCHT_MS) / 1000 - 3 - wurf('leuchten-wann', fenster) * 14;
  const puls = (start: number, dauer: number) => (t > start && t < start + dauer ? Math.sin(((t - start) / dauer) * Math.PI) ** 2 : 0);
  return { staerke: Math.max(puls(0, 0.9), 0.6 * puls(1.3, 1.1)), richtung };
}

/** Die fünf leisen Donnerklänge (Cornelius, 27.12.: alle fünf), abwechselnd. */
export const DONNER_KLAENGE = ['wetter-donner-fern', 'wetter-donner-weit', 'wetter-donner-rollend', 'wetter-donner-kurz', 'wetter-donner-tief'] as const;
export type DonnerKlang = (typeof DONNER_KLAENGE)[number];

/**
 * Das Grollen zum Wetterleuchten: wann es in diesem Zeitfenster kommt (drei bis sechs Sekunden nach dem Leuchten) und
 * welches. Ohne Leuchten `null`. Aus der Uhr gewürfelt wie das Leuchten selbst. Rein.
 */
export function donnerAm(ms: number): { fenster: number; ab: number; name: DonnerKlang } | null {
  const fenster = Math.floor(ms / LEUCHT_MS);
  if (wurf('leuchten', fenster) > 0.55) return null;
  const ab = fenster * LEUCHT_MS + 1000 * (3 + wurf('leuchten-wann', fenster) * 14 + 3 + wurf('donner-wann', fenster) * 3);
  return { fenster, ab, name: DONNER_KLAENGE[Math.floor(wurf('donner-welcher', fenster) * DONNER_KLAENGE.length) % DONNER_KLAENGE.length]! };
}

/**
 * Wie dunstig es ist (0…1): am stärksten bei Nebelwetter und in der Dämmerung, etwas nachts und nach Regen, nie bei
 * Sandsturm oder Schneefall. `daemmer` und `nacht` sind Anteile der Tageszeit, `nass` die Bodenfeuchte. Rein.
 */
export function dunst({ nebel, daemmer, nacht, nass, sand, schnee }: { nebel: number; daemmer: number; nacht: number; nass: number; sand: number; schnee: number }): number {
  return Math.min(1, Math.max(nebel, daemmer * 0.85, nacht * 0.4, nass * 0.45)) * (1 - Math.max(sand, schnee * 0.7));
}
