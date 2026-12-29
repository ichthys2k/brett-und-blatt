/*
 * Das eigene Pferd (Etappe 2 des Pferde-Plans): Kennenlernen, Bindung, Pflege und Aussehen. Reine Daten ohne three, React
 * und DOM. Nichts davon sinkt oder geht verloren: Zähler wachsen nur, beim Zusammenführen zweier Geräte gilt je Zähler
 * das Maximum, beim Aussehen die jüngere Wahl.
 */

export interface PferdAkte {
  v: 1;
  /** Angenommene Äpfel beim Kennenlernen (0 … 3). */
  aepfel: number;
  /** Bindungspunkte. */
  punkte: number;
  /** Gerittene Meter. */
  weg: number;
  /** Gerittene Meter beim letzten Bürsten bzw. Apfel. */
  gebuerstet: number;
  gefuettert: number;
  fell: number;
  name: number;
  sattel: number;
  /** Zeitpunkt der letzten Wahl von Fell, Name oder Sattel. */
  aussehen: number;
}

export const AEPFEL = 3;
export const NAMEN = ['Flocke', 'Kastanie', 'Sturm', 'Honig', 'Nebel', 'Bella', 'Mokka', 'Funke', 'Luna', 'Brezel', 'Amsel', 'Wolke'] as const;
/** Fell und Mähne. */
export const FELLE = [
  { name: 'Fuchs', fell: '#8d5a34', dunkel: '#6b4127', maehne: '#2f2019' },
  { name: 'Rappe', fell: '#35302e', dunkel: '#24201f', maehne: '#151211' },
  { name: 'Schimmel', fell: '#d9d4cc', dunkel: '#b9b2a8', maehne: '#8f877d' },
  { name: 'Falbe', fell: '#c9a15c', dunkel: '#8f6f3c', maehne: '#3b2a18' },
  { name: 'Isabell', fell: '#d8b26e', dunkel: '#c29a58', maehne: '#f2e6c8' },
] as const;
export const SAETTEL = [
  { name: 'Weinrot', farbe: '#8f2f3a', stufe: 1 },
  { name: 'Waldgrün', farbe: '#2f6b47', stufe: 1 },
  { name: 'Himmelblau', farbe: '#3a6ea5', stufe: 1 },
  { name: 'Gold', farbe: '#d4a017', stufe: 4 },
] as const;

export const STUFEN = [
  { name: 'Kennenlernen', ab: 0, weite: 40, ausdauer: 1 },
  { name: 'Vertraut', ab: 20, weite: 120, ausdauer: 1.2 },
  { name: 'Gefährten', ab: 60, weite: 300, ausdauer: 1.4 },
  { name: 'Ein Herz', ab: 130, weite: Infinity, ausdauer: 1.65 },
] as const;
export type Stufe = 1 | 2 | 3 | 4;

/** So viele gerittene Meter geben einen Punkt. */
export const METER_JE_PUNKT = 100;
const SCHMUTZIG_NACH = 600;
const HUNGRIG_NACH = 800;
const BUERSTEN_PUNKTE = 3;
const APFEL_PUNKTE = 2;

export const neueAkte = (): PferdAkte => ({ v: 1, aepfel: 0, punkte: 0, weg: 0, gebuerstet: 0, gefuettert: 0, fell: 0, name: 0, sattel: 0, aussehen: 0 });

export const kennt = (a: PferdAkte): boolean => a.aepfel >= AEPFEL;
export const stufe = (a: PferdAkte): Stufe => STUFEN.reduce<number>((s, x, i) => (a.punkte >= x.ab ? i + 1 : s), 1) as Stufe;
export const stufenWerte = (a: PferdAkte) => STUFEN[stufe(a) - 1]!;
export const schmutzig = (a: PferdAkte): boolean => a.weg - a.gebuerstet >= SCHMUTZIG_NACH;
export const hungrig = (a: PferdAkte): boolean => a.weg - a.gefuettert >= HUNGRIG_NACH;

export function geritten(a: PferdAkte, meter: number): PferdAkte {
  if (!(meter > 0)) return a;
  const weg = a.weg + Math.round(meter);
  return { ...a, weg, punkte: a.punkte + Math.floor(weg / METER_JE_PUNKT) - Math.floor(a.weg / METER_JE_PUNKT) };
}

export function buerste(a: PferdAkte): PferdAkte {
  return schmutzig(a) ? { ...a, gebuerstet: a.weg, punkte: a.punkte + BUERSTEN_PUNKTE } : a;
}

/** Ein Apfel: beim Kennenlernen Vertrauen, danach Bindung, wenn das Pferd Hunger hat. */
export function apfel(a: PferdAkte): PferdAkte {
  if (!kennt(a)) return { ...a, aepfel: a.aepfel + 1 };
  return hungrig(a) ? { ...a, gefuettert: a.weg, punkte: a.punkte + APFEL_PUNKTE } : a;
}

/** Nächstes Fell, nächster Name oder Sattel (nur Sättel der erreichten Stufe). */
export function waehle(a: PferdAkte, was: 'fell' | 'name' | 'sattel', jetzt: number): PferdAkte {
  const frei = SAETTEL.filter((s) => s.stufe <= stufe(a)).length;
  const anzahl = was === 'fell' ? FELLE.length : was === 'name' ? NAMEN.length : frei;
  return { ...a, [was]: (a[was] + 1) % anzahl, aussehen: Math.max(jetzt, a.aussehen + 1) };
}

export function sanitizeAkte(roh: unknown): PferdAkte {
  const o = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const zahl = (k: string, max: number): number => {
    const n = o[k];
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0;
  };
  const weg = zahl('weg', 1e9);
  return {
    v: 1,
    aepfel: zahl('aepfel', AEPFEL),
    punkte: zahl('punkte', 1e7),
    weg,
    gebuerstet: Math.min(weg, zahl('gebuerstet', 1e9)),
    gefuettert: Math.min(weg, zahl('gefuettert', 1e9)),
    fell: zahl('fell', FELLE.length - 1),
    name: zahl('name', NAMEN.length - 1),
    sattel: zahl('sattel', SAETTEL.length - 1),
    aussehen: zahl('aussehen', 1e14),
  };
}

export function mergeAkten(a: PferdAkte, b: PferdAkte): PferdAkte {
  const look = (x: PferdAkte) => [x.aussehen, x.fell, x.name, x.sattel];
  const juenger = a.aussehen !== b.aussehen ? (a.aussehen > b.aussehen ? a : b) : look(a).join() >= look(b).join() ? a : b;
  const max = (k: 'aepfel' | 'punkte' | 'weg' | 'gebuerstet' | 'gefuettert') => Math.max(a[k], b[k]);
  return { v: 1, aepfel: max('aepfel'), punkte: max('punkte'), weg: max('weg'), gebuerstet: max('gebuerstet'), gefuettert: max('gefuettert'), fell: juenger.fell, name: juenger.name, sattel: juenger.sattel, aussehen: juenger.aussehen };
}

export const gleicheAkten = (a: PferdAkte, b: PferdAkte): boolean => JSON.stringify(sanitizeAkte(a)) === JSON.stringify(sanitizeAkte(b));

/** Woher die Akte kommt und wohin sie geschrieben wird (in der Web-App: Spielerpass). */
export interface PferdSpeicher {
  akte: PferdAkte;
  speichern(akte: PferdAkte): void;
}
