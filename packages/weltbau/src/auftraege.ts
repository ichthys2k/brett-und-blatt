/*
 * Aufträge in der Stadt (#2116, Etappe 4 des Ausbaus). Bauende setzen Stationen; Art, Titel und Gegenstand kommen aus
 * festen Listen (kein Freitext in der öffentlichen Stadt). Belohnt wird nur mit einem Stempel, nichts verfällt und nichts
 * kann schiefgehen. Hier stehen nur die Regeln: was gerade das Ziel ist und was ein Besuch bewirkt.
 */
import type { KenneyVec3 as Vec3 } from '@brett-und-blatt/kenney3d/light';
import { LIMITS, type WeltBau } from './types';
import type { WirkArt } from './atmosphaere';

export interface AuftragInfo {
  name: string;
  hilfe: string;
  /** Höchstzahl der Stationen; unter `min` ist der Auftrag noch nicht spielbar. */
  min: number;
  max: number;
}

export const AUFTRAEGE = {
  rundgang: { name: 'Rundgang', hilfe: 'Alle Stationen besuchen', min: 2, max: 6 },
  suche: { name: 'Suche', hilfe: 'Versteckte Dinge finden (erst aus der Nähe zu sehen)', min: 1, max: 6 },
  botengang: { name: 'Botengang', hilfe: 'Erste Station: abholen, zweite: hinbringen', min: 2, max: 2 },
  ausreisser: { name: 'Entlaufenes Huhn', hilfe: 'Das Huhn sitzt mal hier, mal dort und läuft immer wieder weg', min: 1, max: 6 },
} as const satisfies Record<string, AuftragInfo>;
export type AuftragArt = keyof typeof AUFTRAEGE;

export const AUFTRAG_TITEL = [
  'Kleiner Stadtrundgang',
  'Schatzsuche',
  'Post für den Markt',
  'Brot für die Nachbarn',
  'Wo ist das Huhn?',
  'Die schönsten Plätze',
  'Verlorene Sachen',
  'Eilige Lieferung',
  'Rund um den Brunnen',
  'Geheime Ecken',
] as const;

export const AUFTRAG_DINGE = ['Brief', 'Brot', 'Schlüssel', 'Korb', 'Buch', 'Äpfel'] as const;

export interface WeltAuftrag {
  id: string;
  a: AuftragArt;
  /** Nummer in `AUFTRAG_TITEL`. */
  t: number;
  /** Stationen. */
  s: Vec3[];
  /** Botengang: Nummer in `AUFTRAG_DINGE`. */
  d?: number;
  /** Wenn geschafft, dann diese Wirkung an der letzten Station. */
  w?: WirkArt;
}

export const AUFTRAEGE_MAX = 20;
export const STATION_KOSTEN = 10;
/** So nah muss man an eine Station. */
export const STATION_NAH = 2.2;
/** So lange bleibt das Huhn weg, nachdem es gefunden wurde, und so oft wechselt es den Platz. */
export const AUSREISSER_MS = 10 * 60_000;

export const istAuftragArt = (a: unknown): a is AuftragArt => typeof a === 'string' && Object.hasOwn(AUFTRAEGE, a);
export const spielbar = (q: WeltAuftrag): boolean => q.s.length >= AUFTRAEGE[q.a].min;

const rund = (p: Vec3): Vec3 => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000, Math.round(p[2] * 1000) / 1000];
const punktOk = (p: unknown): p is Vec3 =>
  Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v)) && Math.hypot(p[0] as number, p[2] as number) <= LIMITS.radius && (p[1] as number) >= LIMITS.yMin && (p[1] as number) <= LIMITS.yMax;
const nummer = (v: unknown, liste: readonly unknown[]) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < liste.length ? (v as number) : 0);

/** Prüft einen gelesenen Eintrag; `null`, wenn er nicht zu retten ist. */
export function pruefeAuftrag(roh: unknown, wirkArt: (a: unknown) => boolean): WeltAuftrag | null {
  if (typeof roh !== 'object' || roh === null) return null;
  const q = roh as Record<string, unknown>;
  if (typeof q.id !== 'string' || !q.id || q.id.length > 24 || !istAuftragArt(q.a) || !Array.isArray(q.s)) return null;
  const s = q.s.filter(punktOk).slice(0, AUFTRAEGE[q.a].max).map(rund);
  if (s.length === 0) return null;
  return {
    id: q.id,
    a: q.a,
    t: nummer(q.t, AUFTRAG_TITEL),
    s,
    ...(q.a === 'botengang' ? { d: nummer(q.d, AUFTRAG_DINGE) } : {}),
    ...(wirkArt(q.w) ? { w: q.w as WirkArt } : {}),
  };
}

function naechsteId(doc: WeltBau, praefix: string): string {
  const benutzt = new Set((doc.auftraege ?? []).map((q) => q.id));
  let n = benutzt.size + 1;
  while (benutzt.has(`${praefix}q${n}`)) n += 1;
  return `${praefix}q${n}`;
}

/** Legt einen Auftrag mit seiner ersten Station an; `null` bei voller Liste. */
export function neuerAuftrag(doc: WeltBau, q: Omit<WeltAuftrag, 'id' | 's'>, station: Vec3, praefix = ''): { doc: WeltBau; id: string } | null {
  const alte = doc.auftraege ?? [];
  if (alte.length >= AUFTRAEGE_MAX) return null;
  const id = naechsteId(doc, praefix);
  const neu = pruefeAuftrag({ ...q, id, s: [station] }, () => true);
  return neu ? { doc: { ...doc, auftraege: [...alte, neu] }, id } : null;
}

/** Hängt eine Station an; `null`, wenn der Auftrag voll ist oder fehlt. */
export function neueStation(doc: WeltBau, id: string, station: Vec3): WeltBau | null {
  const q = doc.auftraege?.find((e) => e.id === id);
  if (!q || q.s.length >= AUFTRAEGE[q.a].max) return null;
  const s = [...q.s, rund(station)];
  return { ...doc, auftraege: doc.auftraege!.map((e) => (e.id === id ? { ...e, s } : e)) };
}

export function entferneAuftrag(doc: WeltBau, id: string): WeltBau {
  const rest = (doc.auftraege ?? []).filter((q) => q.id !== id);
  const { auftraege: _, ...ohne } = doc;
  return rest.length ? { ...doc, auftraege: rest } : ohne;
}

/** Fortschritt eines Auftrags auf diesem Gerät. */
export interface AuftragStand {
  /** Besuchte Stationen (Bitmaske). */
  b: number;
  /** Schon einmal geschafft. */
  fertig?: boolean;
  /** Ausreißer: wann zuletzt gefunden. */
  gefunden?: number;
}

/** Die Stationen, die gerade ein Ziel sind (als Nummern). */
export function ziele(q: WeltAuftrag, stand: AuftragStand | undefined, ms: number): number[] {
  if (!spielbar(q)) return [];
  if (q.a === 'ausreisser') {
    if (stand?.gefunden !== undefined && ms - stand.gefunden < AUSREISSER_MS) return [];
    return [Math.floor(ms / AUSREISSER_MS) % q.s.length];
  }
  if (stand?.fertig) return [];
  const b = stand?.b ?? 0;
  if (q.a === 'botengang') return [b & 1 ? 1 : 0];
  return q.s.map((_, i) => i).filter((i) => !(b & (1 << i)));
}

export interface Besuch {
  stand: AuftragStand;
  /** Text für die Meldung. */
  text: string;
  /** Der Auftrag ist damit geschafft. */
  fertig: boolean;
}

/** Was geschieht, wenn die Figur bei Station `i` ankommt; `null`, wenn dort gerade nichts ist. */
export function besuche(q: WeltAuftrag, stand: AuftragStand | undefined, i: number, ms: number): Besuch | null {
  if (!ziele(q, stand, ms).includes(i)) return null;
  const titel = AUFTRAG_TITEL[q.t]!;
  if (q.a === 'ausreisser') return { stand: { b: 0, fertig: true, gefunden: ms }, text: `Huhn gefunden! Stempel „${titel}“`, fertig: true };
  const b = (stand?.b ?? 0) | (1 << i);
  const n = q.s.reduce((z, _, k) => z + (b & (1 << k) ? 1 : 0), 0);
  if (n >= q.s.length) return { stand: { b, fertig: true }, text: `Geschafft! Stempel „${titel}“`, fertig: true };
  const text = q.a === 'botengang' ? `${AUFTRAG_DINGE[q.d ?? 0]} abgeholt: jetzt hinbringen` : `${titel}: ${n} von ${q.s.length}`;
  return { stand: { b }, text, fertig: false };
}

/** Was über einer Station steht. */
export function schild(q: WeltAuftrag, stand: AuftragStand | undefined, i: number): string {
  if (q.a === 'ausreisser') return 'Entlaufenes Huhn';
  if (q.a === 'botengang') return i === 0 ? `${AUFTRAG_DINGE[q.d ?? 0]} abholen` : `${AUFTRAG_DINGE[q.d ?? 0]} hierher`;
  const b = stand?.b ?? 0;
  const n = q.s.reduce((z, _, k) => z + (b & (1 << k) ? 1 : 0), 0);
  return `${AUFTRAG_TITEL[q.t]} ${n}/${q.s.length}`;
}
