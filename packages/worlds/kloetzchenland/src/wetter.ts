import { JAHRESZEIT_WETTER, jahreszeitAt, type Jahreszeit } from './jahreszeiten';
import { DAY_LENGTH_MS } from './tageszeit';

/*
 * Wetter für Klötzchenland (Welten-Ausbau 3.H, #1849): reine Funktionen ohne three, React und DOM.
 * Das Wetter hängt nur von Seed und der gemeinsamen Wetteruhr ab; so sehen alle im Raum dasselbe, ohne dass dafür
 * Nachrichten je Tropfen nötig sind. Es verändert die Welt nie (keine Deltas): Regen füllt nichts, Schnee bleibt
 * nicht liegen. Kein Gewitter, kein Blitz (Kinder, Lichtempfindlichkeit). Seit 19.12.2026 standardmäßig an; aus mit `?wetter=0`.
 */

export type WetterArt = 'klar' | 'bewoelkt' | 'regen' | 'schnee';

export const WETTER_ARTEN: readonly WetterArt[] = ['klar', 'bewoelkt', 'regen', 'schnee'];

/** Eine Wetterlage hält einen Spieltag (6 Minuten). */
export const WETTER_SLOT_MS = DAY_LENGTH_MS;

/** Der Übergang zur nächsten Lage dauert so lange (Anteil einer Lage, an beiden Enden je die Hälfte). */
export const WETTER_UEBERGANG = 0.16;

/** Nur das, was ein Gelände-Biom fürs Wetter braucht (`VoxelBiome` aus welt3d, ohne die Abhängigkeit). */
export type WetterBiom = 'wiese' | 'wald' | 'wueste' | 'schnee' | 'sumpf';

const hash = (a: number, b: number): number => {
  let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
};

/** 32-Bit-Hash (FNV-1a) eines Seeds. */
export function wetterSeedHash(seed: string | number): number {
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Grobes Wetter eines Tages ohne Ort: `nass` ist Regen oder Schnee, je nach Biom. */
type Roh = 'klar' | 'bewoelkt' | 'nass';

function rohAt(seed: string | number, tag: number, jahreszeit?: Jahreszeit): Roh {
  const r = hash(wetterSeedHash(seed), Math.trunc(tag)) / 4294967296;
  // Ohne Jahreszeit die feste Verteilung (42 % klar, 30 % bewölkt); mit Jahreszeit gewichtet (`JAHRESZEIT_WETTER`).
  const w = jahreszeit ? JAHRESZEIT_WETTER[jahreszeit] : { klar: 0.42, bewoelkt: 0.3 };
  if (r < w.klar) return 'klar';
  if (r < w.klar + w.bewoelkt) return 'bewoelkt';
  return 'nass';
}

/**
 * Wetter eines Tages (`tag` = Zähler der Wetteruhr, siehe `wetterTag`). Schnee gibt es nur im Schnee-Biom, überall
 * sonst fällt bei nassem Wetter Regen. Ohne Angabe gilt die Wiese.
 */
export function wetterAt(seed: string | number, tag: number, biom: WetterBiom = 'wiese', jahreszeit?: Jahreszeit): WetterArt {
  const roh = rohAt(seed, tag, jahreszeit);
  if (roh === 'nass') return biom === 'schnee' ? 'schnee' : 'regen';
  return roh;
}

/** Zähler der Wetterlage zur Wetteruhr (Millisekunden). */
export function wetterTag(uhrMs: number): number {
  return Math.floor(uhrMs / WETTER_SLOT_MS);
}

/** Wolkigkeit 0..1 und Niederschlag 0..1 einer Art. */
export function wetterWerte(art: WetterArt): { wolken: number; nass: number } {
  switch (art) {
    case 'klar':
      return { wolken: 0, nass: 0 };
    case 'bewoelkt':
      return { wolken: 0.55, nass: 0 };
    default:
      return { wolken: 1, nass: 1 };
  }
}

export interface WetterZustand {
  /** Vorherrschende Art; bei Niederschlag unter 0,15 zählt noch die Wolkenlage. */
  art: WetterArt;
  /** Wolkigkeit 0..1 (für Licht und Nebel). */
  wolken: number;
  /** Stärke des Niederschlags 0..1 (für die Teilchen). */
  staerke: number;
  /** Der Niederschlag fällt als Schnee. */
  schnee: boolean;
}

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * Wetter zu einem Zeitpunkt der Wetteruhr, stetig: Am Rand einer Lage wird sanft zur Nachbarlage übergeblendet
 * (nie ein Sprung). `biom` ist das Biom am Standort der Kamera.
 */
export function wetterZustand(seed: string | number, uhrMs: number, biom: WetterBiom = 'wiese', jahreszeiten = false): WetterZustand {
  const tag = wetterTag(uhrMs);
  // Mit Jahreszeiten gewichtet die Jahreszeit der jeweiligen Lage (aus der Wetteruhr, daher bei allen im Raum gleich).
  const zeit = (t: number): Jahreszeit | undefined => (jahreszeiten ? jahreszeitAt(t * WETTER_SLOT_MS) : undefined);
  const f = (uhrMs - tag * WETTER_SLOT_MS) / WETTER_SLOT_MS; // 0..1 in der Lage
  const half = WETTER_UEBERGANG / 2;
  const here = wetterWerte(wetterAt(seed, tag, biom, zeit(tag)));
  let wolken = here.wolken;
  let staerke = here.nass;
  let schnee = wetterAt(seed, tag, biom, zeit(tag)) === 'schnee';
  const neighbour = f < half ? tag - 1 : f > 1 - half ? tag + 1 : null;
  if (neighbour !== null) {
    const nArt = wetterAt(seed, neighbour, biom, zeit(neighbour));
    const n = wetterWerte(nArt);
    // 0,5 genau an der Grenze, 1 mitten in der Lage
    const w = f < half ? 0.5 + 0.5 * smooth(f / half) : 0.5 + 0.5 * smooth((1 - f) / half);
    wolken = n.wolken + (here.wolken - n.wolken) * w;
    staerke = n.nass + (here.nass - n.nass) * w;
    if (here.nass === 0 && n.nass > 0) schnee = nArt === 'schnee';
  }
  const art: WetterArt = staerke >= 0.15 ? (schnee ? 'schnee' : 'regen') : wolken >= 0.3 ? 'bewoelkt' : 'klar';
  return { art, wolken, staerke, schnee };
}

/** Name für Anzeige und Vorlesen. */
export const WETTER_NAMEN: Readonly<Record<WetterArt, string>> = {
  klar: 'Klar',
  bewoelkt: 'Bewölkt',
  regen: 'Regen',
  schnee: 'Schnee',
};

/** Stimmung für Licht und Nebel: wie stark der Tag gedämpft und der Himmel grauer wird. Nie dunkler als 0,78. */
export function wetterStimmung(z: WetterZustand): { hell: number; grau: number; nebel: number } {
  const w = Math.min(1, Math.max(0, z.wolken));
  return { hell: 1 - 0.22 * w, grau: 0.55 * w, nebel: 1 - 0.3 * Math.min(1, z.staerke) };
}

/** Wetter ist standardmäßig an (seit 19.12.2026); aus mit `?wetter=0` (Adresse oder Hash) oder gespeichert `0` unter `brett-und-blatt:wetter`. */
export const WETTER_SWITCH_KEY = 'brett-und-blatt:wetter';

export function wetterEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('wetter');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

/** So oft schickt die Raumleitung ihre Wetteruhr (Millisekunden); Nachzügler bekommen sie sofort. */
export const WETTER_SYNC_INTERVAL_MS = 20_000;

/** Eine gültige Wetteruhr: endlich, nicht negativ, nicht absurd groß. */
export function isWetterUhr(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e14;
}

/**
 * Die gemeinsame Wetteruhr eines Raums, gleiches Muster wie `DaySync`: Die Raumleitung sendet ihre Uhr, alle anderen
 * folgen ihr über einen Versatz zur eigenen Uhr (bei falsch gehender Uhr läuft das Wetter trotzdem gleich). Ohne
 * Nachricht (Solo, noch nichts gehört) gilt die eigene Uhr.
 */
export class WetterSync {
  private offsetMs = 0;
  /** Hat dieses Gerät schon eine Uhr von der Raumleitung bekommen? */
  synced = false;

  /** Die Wetteruhr in Millisekunden. */
  uhr(nowMs: number): number {
    return Math.max(0, nowMs + this.offsetMs);
  }

  receive(uhr: unknown, nowMs: number): boolean {
    if (!isWetterUhr(uhr)) return false;
    this.offsetMs = uhr - nowMs;
    this.synced = true;
    return true;
  }
}

/** So viele Teilchen höchstens, je nach Gerät (Quest, Handy, Rechner). */
export type WetterGeraet = 'quest' | 'handy' | 'desktop';
export const WETTER_MAX_TEILCHEN: Readonly<Record<WetterGeraet, number>> = { quest: 800, handy: 1500, desktop: 3000 };

/** Teilchenzahl zu Gerät, Stärke und Bewegungsreduzierung: bei `prefers-reduced-motion` nur eine Andeutung. */
export function teilchenAnzahl(geraet: WetterGeraet, staerke: number, ruhig: boolean): number {
  const s = Math.min(1, Math.max(0, staerke));
  const max = ruhig ? Math.min(120, WETTER_MAX_TEILCHEN[geraet]) : WETTER_MAX_TEILCHEN[geraet];
  return Math.round(max * s);
}

/** Kantenlänge des Quaders (in Blöcken) um die Kamera, in dem die Teilchen fallen, und seine Höhe. */
export const WETTER_BOX = 26;
export const WETTER_HOEHE = 16;

export interface TeilchenPose {
  x: number;
  y: number;
  z: number;
}

const unit = (i: number, salt: number): number => hash(i + 1, salt) / 4294967296;

/**
 * Lage des Teilchens `i` zur Zeit `t` (Sekunden) in einem Quader um die Kamera. Die Teilchen stehen in der Welt fest und
 * fallen von oben nach unten (Schnee langsamer und mit Schwanken); der Quader wandert mit der Kamera, indem Teilchen,
 * die hinten herausfallen, vorn wieder auftauchen. Kein Zustand, keine Kollision je Teilchen: Wer unter `oberflaeche`
 * ankommt, gilt als gelandet (`gelandet`).
 */
export function teilchenPose(i: number, t: number, cam: { x: number; y: number; z: number }, schnee: boolean, out: TeilchenPose = { x: 0, y: 0, z: 0 }): TeilchenPose {
  const speed = schnee ? 1.6 + unit(i, 3) * 0.8 : 14 + unit(i, 3) * 5;
  const wrap = (v: number, size: number): number => ((v % size) + size) % size;
  const bx = unit(i, 1) * WETTER_BOX;
  const bz = unit(i, 2) * WETTER_BOX;
  const x = cam.x - WETTER_BOX / 2 + wrap(bx - cam.x + WETTER_BOX / 2, WETTER_BOX);
  const z = cam.z - WETTER_BOX / 2 + wrap(bz - cam.z + WETTER_BOX / 2, WETTER_BOX);
  const fall = wrap(unit(i, 4) * WETTER_HOEHE - t * speed, WETTER_HOEHE);
  out.x = x + (schnee ? Math.sin(t * 0.9 + unit(i, 5) * 6.28) * 0.5 : 0);
  out.y = cam.y - 4 + fall;
  out.z = z + (schnee ? Math.cos(t * 0.7 + unit(i, 6) * 6.28) * 0.5 : 0);
  return out;
}

/** Ein Teilchen, das tiefer als die Oberfläche seiner Spalte liegt, ist gelandet und wird nicht gezeichnet. */
export function gelandet(y: number, oberflaeche: number): boolean {
  return y < oberflaeche;
}
