/*
 * Bewohner und Tiere (#2116, Etappe 3 des Ausbaus): gesetzt wird ein Revier (Punkt mit Radius), nicht jede Bewegung.
 * Wo jemand gerade ist, folgt allein aus Kennung und gemeinsamer Uhr; so sehen alle dasselbe, ohne Netzverkehr.
 * Bewohner sagen nur feste Sätze. Rein, ohne three und DOM.
 */
import type { WeltBau } from './types';

export interface TierInfo {
  name: string;
  kit: 'cube-pets';
  model: string;
  /** Skalierung des Modells. */
  skala: number;
  /** Meter je Sekunde. */
  tempo: number;
  /** So nah darf man kommen, dann weicht es aus. */
  scheu: number;
  /** Fliegt so hoch über dem Boden (Meter); fehlt = läuft. */
  flug?: number;
}

export const TIERE = {
  kueken: { name: 'Küken', kit: 'cube-pets', model: 'animal-chick', skala: 0.3, tempo: 0.8, scheu: 1.6 },
  hase: { name: 'Hasen', kit: 'cube-pets', model: 'animal-bunny', skala: 0.36, tempo: 1.8, scheu: 3 },
  katze: { name: 'Katzen', kit: 'cube-pets', model: 'animal-cat', skala: 0.4, tempo: 1.1, scheu: 1 },
  hund: { name: 'Hunde', kit: 'cube-pets', model: 'animal-dog', skala: 0.48, tempo: 1.6, scheu: 0.8 },
  schwein: { name: 'Schweine', kit: 'cube-pets', model: 'animal-pig', skala: 0.55, tempo: 0.7, scheu: 1.4 },
  kuh: { name: 'Kühe', kit: 'cube-pets', model: 'animal-cow', skala: 0.75, tempo: 0.5, scheu: 1.6 },
  reh: { name: 'Rehe', kit: 'cube-pets', model: 'animal-deer', skala: 0.62, tempo: 1.2, scheu: 5 },
  fuchs: { name: 'Füchse', kit: 'cube-pets', model: 'animal-fox', skala: 0.45, tempo: 1.6, scheu: 5 },
  biber: { name: 'Biber', kit: 'cube-pets', model: 'animal-beaver', skala: 0.42, tempo: 0.7, scheu: 2 },
  biene: { name: 'Bienen', kit: 'cube-pets', model: 'animal-bee', skala: 0.22, tempo: 1.4, scheu: 0, flug: 1 },
} as const satisfies Record<string, TierInfo>;
export type TierArt = keyof typeof TIERE;
export type WesenArt = TierArt | 'bewohner';

/** Tiere, die nur als Zierde in Landschaften leben (#2256): im Welt-Editor nicht setzbar und nie gespeichert. */
export const ZIERTIERE = {
  wildschwein: { name: 'Wildschweine', kit: 'cube-pets', model: 'animal-hog', skala: 0.52, tempo: 0.8, scheu: 4 },
  raupe: { name: 'Raupen', kit: 'cube-pets', model: 'animal-caterpillar', skala: 0.22, tempo: 0.25, scheu: 0 },
  bergvogel: { name: 'Bergvögel', kit: 'cube-pets', model: 'animal-parrot', skala: 0.32, tempo: 2.2, scheu: 0, flug: 6 },
  // Savanne (#2257): so groß, dass man neben ihnen klein ist.
  elefant: { name: 'Elefanten', kit: 'cube-pets', model: 'animal-elephant', skala: 2.2, tempo: 0.8, scheu: 0 },
  giraffe: { name: 'Giraffen', kit: 'cube-pets', model: 'animal-giraffe', skala: 2.3, tempo: 1, scheu: 4 },
  loewe: { name: 'Löwen', kit: 'cube-pets', model: 'animal-lion', skala: 0.95, tempo: 1, scheu: 0 },
  affe: { name: 'Affen', kit: 'cube-pets', model: 'animal-monkey', skala: 0.5, tempo: 1.7, scheu: 3 },
  warzenschwein: { name: 'Warzenschweine', kit: 'cube-pets', model: 'animal-hog', skala: 0.55, tempo: 1.4, scheu: 5 },
  // Bambusberge (#2385).
  panda: { name: 'Pandas', kit: 'cube-pets', model: 'animal-panda', skala: 0.85, tempo: 0.45, scheu: 0 },
  koala: { name: 'Koalas', kit: 'cube-pets', model: 'animal-koala', skala: 0.55, tempo: 0.35, scheu: 1.5 },
  // Regenwald (#2392).
  tiger: { name: 'Tiger', kit: 'cube-pets', model: 'animal-tiger', skala: 0.9, tempo: 0.7, scheu: 0 },
  papagei: { name: 'Papageien', kit: 'cube-pets', model: 'animal-parrot', skala: 0.4, tempo: 2.4, scheu: 0, flug: 8 },
  // Nebenwelten (#2258): Höhlenkrebse und für Geschrumpfte riesige Insekten.
  hoehlenkrebs: { name: 'Höhlenkrebse', kit: 'cube-pets', model: 'animal-crab', skala: 0.45, tempo: 0.5, scheu: 2 },
  riesenbiene: { name: 'Riesenbienen', kit: 'cube-pets', model: 'animal-bee', skala: 1.5, tempo: 2, scheu: 0, flug: 2.6 },
  riesenraupe: { name: 'Riesenraupen', kit: 'cube-pets', model: 'animal-caterpillar', skala: 1.6, tempo: 0.45, scheu: 0 },
} as const satisfies Record<string, TierInfo>;
export type ZierArt = keyof typeof ZIERTIERE;

/** Ein Revier der Zierde: wie ein gesetztes, dazu die Zier-Tiere. */
export type ZierWesen = Omit<Wesen, 'a'> & { a: WesenArt | ZierArt };

export const tierInfo = (a: TierArt | ZierArt): TierInfo => (Object.hasOwn(ZIERTIERE, a) ? ZIERTIERE[a as ZierArt] : TIERE[a as TierArt]);

/** Was Bewohner sagen können: nur diese Sätze. */
export const SAETZE = [
  'Grüß Gott!',
  'Schönen Tag!',
  'Hallo!',
  'Schön, dass du da bist.',
  'Heute riecht es nach frischen Mutscheln.',
  'Am Marktplatz ist was los.',
  'Spielst du eine Runde mit?',
  'Die Achalm sieht man bis hier.',
] as const;

export interface Wesen {
  id: string;
  a: WesenArt;
  p: [number, number, number];
  /** Radius des Reviers in Metern. */
  r: number;
  /** Anzahl der Tiere bzw. Bewohner. */
  n: number;
  /** Nummer des Satzes, den Bewohner sagen. */
  s?: number;
}

export const WESEN_MAX = 80;
export const REVIER = { min: 1, max: 30, standard: 6 } as const;
export const ANZAHL_MAX = { bewohner: 3, tier: 6 } as const;
/** Punkte im Baubudget der Zone je Kopf. */
export const WESEN_KOSTEN = { bewohner: 30, tier: 10 } as const;

export const istWesenArt = (v: unknown): v is WesenArt => v === 'bewohner' || (typeof v === 'string' && Object.hasOwn(TIERE, v));
export const wesenKosten = (w: Pick<Wesen, 'a' | 'n'>): number => w.n * (w.a === 'bewohner' ? WESEN_KOSTEN.bewohner : WESEN_KOSTEN.tier);
export const anzahlMax = (a: WesenArt): number => (a === 'bewohner' ? ANZAHL_MAX.bewohner : ANZAHL_MAX.tier);

/** Prüft Zahlen und bringt sie in die Grenzen; `null`, wenn etwas fehlt. */
export function pruefeWesen(id: string, a: unknown, p: readonly [number, number, number], r: unknown, n: unknown, s: unknown): Wesen | null {
  if (!istWesenArt(a) || typeof r !== 'number' || !Number.isFinite(r) || typeof n !== 'number' || !Number.isFinite(n)) return null;
  const w: Wesen = {
    id,
    a,
    p: [p[0], p[1], p[2]],
    r: Math.round(Math.min(REVIER.max, Math.max(REVIER.min, r)) * 10) / 10,
    n: Math.min(anzahlMax(a), Math.max(1, Math.round(n))),
  };
  if (a === 'bewohner' && Number.isInteger(s) && (s as number) >= 0 && (s as number) < SAETZE.length) w.s = s as number;
  return w;
}

export function setzeWesen(doc: WeltBau, a: WesenArt, p: [number, number, number], r: number, n: number, s?: number): WeltBau | null {
  const liste = doc.wesen ?? [];
  if (liste.length >= WESEN_MAX) return null;
  const vor = doc.praefix ? `${doc.praefix}-l` : 'l';
  let max = 0;
  for (const w of liste) {
    const rest = w.id.startsWith(vor) ? w.id.slice(vor.length) : '';
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  const rund = (v: number) => Math.round(v * 100) / 100;
  const w = pruefeWesen(`${vor}${max + 1}`, a, [rund(p[0]), rund(p[1]), rund(p[2])], r, n, s);
  return w ? { ...doc, wesen: [...liste, w] } : null;
}

export function wesenBei(doc: Pick<WeltBau, 'wesen'>, x: number, z: number, abstand = 5): Wesen | null {
  let beste: Wesen | null = null;
  let weit = abstand;
  for (const w of doc.wesen ?? []) {
    const d = Math.hypot(w.p[0] - x, w.p[2] - z);
    if (d <= weit) [beste, weit] = [w, d];
  }
  return beste;
}

export function entferneWesen(doc: WeltBau, id: string): WeltBau {
  const rest = (doc.wesen ?? []).filter((w) => w.id !== id);
  const next = { ...doc };
  if (rest.length > 0) next.wesen = rest;
  else delete next.wesen;
  return next;
}

// ---------- Bewegung ----------

/** Alle paar Sekunden sucht sich jedes Wesen ein neues Ziel. */
export const TAKT_MS = 9000;

export interface Sitz {
  x: number;
  z: number;
  yaw: number;
}

export interface LebensRaum {
  /** Darf man dort stehen? */
  frei: (x: number, z: number) => boolean;
  /** Bänke, auf die sich Bewohner setzen. */
  sitze?: readonly Sitz[];
}

export interface Lage {
  x: number;
  z: number;
  yaw: number;
  tut: 'gehen' | 'stehen' | 'sitzen' | 'fressen';
}

export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function sichtFrei(umg: LebensRaum, ax: number, az: number, bx: number, bz: number, rest = 0): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  const bis = d - rest;
  for (let t = 0.6; t <= bis; t += 0.6) if (!umg.frei(ax + ((bx - ax) * t) / d, az + ((bz - az) * t) / d)) return false;
  return true;
}

interface Ziel {
  x: number;
  z: number;
  sitz?: Sitz;
}

/** Ziel des Takts: vom Revier-Mittelpunkt aus erreichbar, sonst der Mittelpunkt selbst. */
function ziel(w: ZierWesen, i: number, takt: number, umg: LebensRaum): Ziel {
  const basis = `${w.id}/${i}/${takt}`;
  const [mx, , mz] = w.p;
  if (w.a === 'bewohner' && umg.sitze && hash01(`${basis}/bank`) < 0.3) {
    const nah = umg.sitze.filter((s) => Math.hypot(s.x - mx, s.z - mz) <= w.r && sichtFrei(umg, mx, mz, s.x, s.z, 1.2));
    const s = nah[Math.floor(hash01(`${basis}/platz`) * nah.length)];
    if (s) return { x: s.x, z: s.z, sitz: s };
  }
  for (let v = 0; v < 6; v += 1) {
    const a = hash01(`${basis}/${v}/a`) * Math.PI * 2;
    const d = Math.sqrt(hash01(`${basis}/${v}/d`)) * w.r;
    const x = mx + Math.cos(a) * d;
    const z = mz + Math.sin(a) * d;
    if (umg.frei(x, z) && sichtFrei(umg, mx, mz, x, z)) return { x, z };
  }
  return { x: mx, z: mz };
}

/** Der Weg eines Takts; er ändert sich bis zum nächsten nicht und kann gemerkt werden. */
export interface Weg {
  takt: number;
  punkte: [number, number][];
  laengen: number[];
  lang: number;
  dauer: number;
  /** Was am Ziel geschieht. */
  ende: Lage;
}

export function taktBei(w: Pick<ZierWesen, 'id'>, i: number, ms: number): { takt: number; sek: number } {
  const versetzt = ms + hash01(`${w.id}/${i}`) * TAKT_MS;
  const takt = Math.floor(versetzt / TAKT_MS);
  return { takt, sek: (versetzt - takt * TAKT_MS) / 1000 };
}

export function wegBei(w: ZierWesen, i: number, takt: number, umg: LebensRaum): Weg {
  const von = ziel(w, i, takt - 1, umg);
  const nach = ziel(w, i, takt, umg);
  const tempo = w.a === 'bewohner' ? 1.1 : tierInfo(w.a).tempo;
  // Direkter Weg, wenn frei, sonst über den Mittelpunkt (von dort sind beide Ziele erreichbar).
  const punkte: [number, number][] = sichtFrei(umg, von.x, von.z, nach.x, nach.z, nach.sitz ? 1.2 : 0)
    ? [[von.x, von.z], [nach.x, nach.z]]
    : [[von.x, von.z], [w.p[0], w.p[2]], [nach.x, nach.z]];
  const laengen = punkte.slice(1).map((p, k) => Math.hypot(p[0] - punkte[k]![0], p[1] - punkte[k]![1]));
  const lang = laengen.reduce((a, b) => a + b, 0);
  const [a, b] = [punkte[punkte.length - 2]!, punkte[punkte.length - 1]!];
  const yaw = lang > 0.05 ? Math.atan2(b[0] - a[0], b[1] - a[1]) : hash01(`${w.id}/${i}/${takt}/blick`) * Math.PI * 2;
  const ende: Lage = nach.sitz
    ? { x: nach.x, z: nach.z, yaw: nach.sitz.yaw, tut: 'sitzen' }
    : { x: nach.x, z: nach.z, yaw, tut: w.a !== 'bewohner' && hash01(`${w.id}/${i}/${takt}/tun`) < 0.5 ? 'fressen' : 'stehen' };
  return { takt, punkte, laengen, lang, dauer: Math.min((TAKT_MS / 1000) * 0.8, lang / tempo), ende };
}

/** Lage `sek` Sekunden nach Beginn des Wegs. */
export function lageAuf(weg: Weg, sek: number): Lage {
  if (sek >= weg.dauer || weg.lang <= 0.05) return weg.ende;
  let rest = (sek / weg.dauer) * weg.lang;
  let k = 0;
  while (k < weg.laengen.length - 1 && rest > weg.laengen[k]!) rest -= weg.laengen[k++]!;
  const [a, b] = [weg.punkte[k]!, weg.punkte[k + 1]!];
  const l = weg.laengen[k]!;
  const f = l > 0 ? Math.min(1, rest / l) : 1;
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), tut: 'gehen' };
}

/** Wo das `i`-te Wesen eines Reviers zur Zeit `ms` ist und was es tut. */
export function lageBei(w: ZierWesen, i: number, ms: number, umg: LebensRaum): Lage {
  const { takt, sek } = taktBei(w, i, ms);
  return lageAuf(wegBei(w, i, takt, umg), sek);
}
