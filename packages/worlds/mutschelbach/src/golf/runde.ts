/*
 * Eine Runde im Minigolf-Park (#2112), reine Logik ohne Oberfläche: Ergebnisse je Bahn, der Ball auf der laufenden Bahn und
 * die Ereignisse fürs Netz. Gespeichert wird nur die eigene Bestrunde, und nur auf diesem Gerät.
 */
import { BAHNEN, HOECHSTENS, LOECHER, PAR_GESAMT, bahn } from './bahnen';
import { istSchlag, rastern, type Schlag } from './schlag';
import type { RollEnd, RollVec } from '@brett-und-blatt/physik3d/roll';

export interface Runde {
  /** Schläge je Bahn (Index 0 = Bahn 1), 0 = noch nicht gespielt. */
  karte: readonly number[];
  /** Bahn, auf der man gerade spielt. */
  bahn: number | null;
  /** Schläge auf dieser Bahn, samt Strafschlägen. */
  schlaege: number;
  /** Lage des eigenen Balls (Raster, vom Abschlag aus). */
  ball: readonly [number, number, number];
}

export const leereKarte = (): number[] => new Array<number>(LOECHER).fill(0);
export const neueRunde = (): Runde => ({ karte: leereKarte(), bahn: null, schlaege: 0, ball: [0, 0, 0] });

/** An den Abschlag treten; ein angefangener Ball bleibt liegen, eine fertige Bahn beginnt neu. */
export function abschlagen(r: Runde, nr: number): Runde {
  const b = bahn(nr);
  if (!b) return r;
  if (r.bahn === nr && r.schlaege > 0) return r;
  return { ...r, bahn: nr, schlaege: 0, ball: rastern(b.abschlag) };
}

export type Ausgang =
  | { art: 'liegt'; schlaege: number }
  /** Ball im Aus oder im Wasser: zurück an die alte Stelle, ein Strafschlag. */
  | { art: 'aus'; schlaege: number }
  | { art: 'loch'; schlaege: number }
  /** Höchstzahl erreicht: Die Bahn ist vorbei. */
  | { art: 'schluss'; schlaege: number };

/** Verrechnet einen fertigen Schlag. */
export function nachSchlag(r: Runde, ende: RollEnd, stop: RollVec): { runde: Runde; ausgang: Ausgang } {
  if (r.bahn === null) return { runde: r, ausgang: { art: 'liegt', schlaege: r.schlaege } };
  const fertig = (n: number): Runde => ({ ...r, bahn: null, schlaege: 0, karte: r.karte.map((v, i) => (i === r.bahn! - 1 ? n : v)) });
  const n = r.schlaege + 1;
  if (ende === 'cup') return { runde: fertig(n), ausgang: { art: 'loch', schlaege: n } };
  const gezaehlt = ende === 'out' ? n + 1 : n;
  if (gezaehlt >= HOECHSTENS) return { runde: fertig(HOECHSTENS), ausgang: { art: 'schluss', schlaege: HOECHSTENS } };
  if (ende === 'out') return { runde: { ...r, schlaege: gezaehlt }, ausgang: { art: 'aus', schlaege: gezaehlt } };
  return { runde: { ...r, schlaege: n, ball: rastern(stop) }, ausgang: { art: 'liegt', schlaege: n } };
}

export const gespielt = (karte: readonly number[]): number => karte.filter((n) => n > 0).length;
export const summe = (karte: readonly number[]): number => karte.reduce((a, b) => a + b, 0);
export const rundeFertig = (karte: readonly number[]): boolean => gespielt(karte) === LOECHER;
/** Nächste Bahn, die noch fehlt: erst dahinter, dann von vorn; null, wenn alle gespielt sind. */
export function naechsteBahn(karte: readonly number[], nach: number): number | null {
  for (let i = 0; i < LOECHER; i += 1) {
    const nr = ((nach + i) % LOECHER) + 1;
    if (!karte[nr - 1]) return nr;
  }
  return null;
}

/** Ergebnis in Worten; ohne Fachwörter, die Kinder nicht kennen. */
export function ergebnisWort(schlaege: number, par: number): string {
  if (schlaege === 1) return 'Mit einem Schlag!';
  if (schlaege < par) return 'Besser als Par!';
  if (schlaege === par) return 'Genau Par!';
  if (schlaege >= HOECHSTENS) return 'Weiter geht es!';
  return 'Eingelocht!';
}

/** Abstand zu Par als Text: „1 unter Par“. */
export function parText(schlaege: number, par: number): string {
  const d = schlaege - par;
  return d === 0 ? 'genau Par' : d < 0 ? `${-d} unter Par` : `${d} über Par`;
}

/** Par der schon gespielten Bahnen. */
export const parBisher = (karte: readonly number[]): number => BAHNEN.reduce((n, b, i) => n + (karte[i] ? b.par : 0), 0);

export const PARK_BESTWERT_KEY = 'brett-und-blatt:minigolf-park-best';

export function bestwertLesen(): number | null {
  try {
    const n = Number(localStorage.getItem(PARK_BESTWERT_KEY));
    return Number.isInteger(n) && n >= LOECHER && n <= LOECHER * HOECHSTENS ? n : null;
  } catch {
    return null;
  }
}

/** Merkt eine fertige Runde, wenn sie die beste ist. */
export function bestwertMerken(gesamt: number): { best: number; neu: boolean } {
  const alt = bestwertLesen();
  if (alt !== null && alt <= gesamt) return { best: alt, neu: false };
  try {
    localStorage.setItem(PARK_BESTWERT_KEY, String(gesamt));
  } catch {
    /* ohne Speicher gilt der Wert nur jetzt */
  }
  return { best: gesamt, neu: true };
}

export { PAR_GESAMT };

// ---------- Netz ----------

/** Ein Schlag: daraus rechnet jedes Gerät denselben Weg. Kein Text, nur ganze Zahlen in festen Grenzen. */
export interface GolfSchlagEreignis {
  type: 'golf';
  by: string;
  s: Schlag;
}
/** Die eigene Ergebniskarte: Schläge je Bahn, 0 = noch offen. */
export interface GolfKartenEreignis {
  type: 'golfkarte';
  by: string;
  k: readonly number[];
}
export type GolfEreignis = GolfSchlagEreignis | GolfKartenEreignis;

export function istGolfEreignis(ev: { type?: unknown; s?: unknown; k?: unknown }): boolean {
  if (ev.type === 'golf') return istSchlag(ev.s);
  if (ev.type === 'golfkarte') return Array.isArray(ev.k) && ev.k.length === LOECHER && ev.k.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= HOECHSTENS);
  return false;
}

/** Eine Zeile der gemeinsamen Karte. */
export interface KartenZeile {
  id: string;
  name: string;
  karte: readonly number[];
  ich?: boolean;
}

/** Ordnung der gemeinsamen Karte: man selbst zuerst, dann nach Namen – keine Rangfolge. */
export function kartenZeilen(zeilen: readonly KartenZeile[]): KartenZeile[] {
  return [...zeilen].sort((a, b) => Number(b.ich ?? false) - Number(a.ich ?? false) || a.name.localeCompare(b.name, 'de') || (a.id < b.id ? -1 : 1));
}
