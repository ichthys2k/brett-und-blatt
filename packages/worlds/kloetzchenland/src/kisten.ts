import {
  applyIntent,
  beutelToContainer,
  containerToBeutel,
  createContainer,
  defOf,
  type Container,
  type HudIntent,
  type IntentRefusal,
  type ItemStack,
} from '@brett-und-blatt/hud/light';
import { BEUTEL_ID, KISTENBLOCK_ID, KISTENBLOCK_SIZE, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS } from './hud';
import type { Beutel } from './kreislauf';

/*
 * Kisten als Blöcke (Welten-Ausbau 3.C, #1843, Anschluss an `packages/hud`): Der Inhalt einer Kiste liegt nicht in den
 * Block-Deltas, sondern in einer Liste `kisten` im Dokument (Schlüssel „x,y,z“ der Blockzelle). Hier steht, was ohne Netz
 * und ohne Oberfläche geht: Form der Liste, Prüfung beim Laden, Umlagern allein (Behälter mit `authority: 'local'`). Im Raum
 * entscheidet die Raumleitung (`kistenNet.ts`, Behälter mit `authority: 'host'`). Nichts geht verloren: Eine Kiste mit
 * Inhalt lässt sich nicht abbauen („Erst ausräumen“).
 */

/** Höchstzahl je Platz (wie `maxStack` der Fundstücke) und Plätze je Kiste. */
export const KISTEN_STACK_MAX = 99;
export const KISTEN_SLOTS = KISTENBLOCK_SIZE;
/** So viele gefüllte Kisten hält ein Dokument höchstens (Platz im Speicher). */
export const KISTEN_MAX = 128;
export const KISTE_NOTICE_FULL = 'Erst ausräumen – in der Kiste liegt noch etwas.';

export interface KisteSlot {
  item: string;
  count: number;
}

/** Inhalt einer Kiste: bis zu neun Plätze, leere Plätze `null`. */
export type KisteSlots = readonly (KisteSlot | null)[];
/** Alle gefüllten Kisten eines Dokuments, Schlüssel „x,y,z“. Leere Kisten stehen nicht darin. */
export type KistenInhalt = Readonly<Record<string, KisteSlots>>;

export type KistePosition = readonly [number, number, number];

export function kistenKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function kistenKeyOf(pos: KistePosition): string {
  return kistenKey(pos[0], pos[1], pos[2]);
}

/** Ort aus einem Schlüssel „x,y,z“ oder `null`. */
export function parseKistenKey(key: string): KistePosition | null {
  const m = /^(-?\d{1,5}),(-?\d{1,5}),(-?\d{1,5})$/.exec(key);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function kisteIsEmpty(slots: KisteSlots | null | undefined): boolean {
  return !slots || slots.every((s) => s === null || s.count <= 0);
}

/** Behälter `kistenblock` mit diesem Inhalt (leere Plätze aufgefüllt). */
export function containerOfSlots(slots: KisteSlots | null | undefined, authority: 'host' | 'local' = 'host', rev = 0): Container {
  const def = KLOETZCHEN_HUD.containers.find((c) => c.id === KISTENBLOCK_ID)!;
  const c = { ...createContainer(def, { kind: 'world' }), authority, rev };
  (slots ?? []).slice(0, KISTEN_SLOTS).forEach((s, i) => {
    if (s && s.count > 0) c.slots[i] = { item: s.item, count: s.count };
  });
  return c;
}

/** Inhalt eines Behälters ohne leere Plätze am Ende (kompakt zum Speichern). */
export function slotsOfContainer(c: Container): (KisteSlot | null)[] {
  const out: (KisteSlot | null)[] = c.slots.slice(0, KISTEN_SLOTS).map((s) => (s ? { item: s.item, count: s.count } : null));
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

/** Neue Liste mit diesem Inhalt an `key`; eine leere Kiste fällt aus der Liste. */
export function withKiste(kisten: KistenInhalt | undefined, key: string, slots: KisteSlots): KistenInhalt {
  const { [key]: _old, ...rest } = kisten ?? {};
  void _old;
  return kisteIsEmpty(slots) ? rest : { ...rest, [key]: trimSlots(slots) };
}

function trimSlots(slots: KisteSlots): KisteSlots {
  const out = slots.slice(0, KISTEN_SLOTS).map((s) => (s ? { item: s.item, count: s.count } : null));
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

/** Kennung eines Gegenstands: bekannt oder wenigstens von der Form einer Kennung (wie am Server). */
export const isKisteItem = (item: string): boolean => Boolean(defOf(KLOETZCHEN_ITEMS, item)) || /^[a-z][a-z0-9-]{0,31}$/.test(item);

/** Ein Platz aus einem unbekannten Wert: Kennung, 1..99 Stück. */
function slotOf(raw: unknown): KisteSlot | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  // Unbekannte Arten (neuerer Stand) bleiben liegen, statt die ganze Kiste zu verwerfen.
  if (typeof r.item !== 'string' || !isKisteItem(r.item)) return undefined;
  if (typeof r.count !== 'number' || !Number.isInteger(r.count) || r.count < 1 || r.count > KISTEN_STACK_MAX) return undefined;
  return { item: r.item, count: r.count };
}

/** Liest die Liste aus einem unbekannten Wert; Unlesbares fällt weg (nie ein Absturz), mehr als `KISTEN_MAX` werden gekappt. */
export function parseKisten(raw: unknown): KistenInhalt {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, KisteSlots> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= KISTEN_MAX) break;
    if (!parseKistenKey(key) || !Array.isArray(value) || value.length > KISTEN_SLOTS) continue;
    const slots = value.map(slotOf);
    if (slots.some((s) => s === undefined)) continue;
    const clean = slots as (KisteSlot | null)[];
    if (!kisteIsEmpty(clean)) out[key] = trimSlots(clean);
  }
  return out;
}

/** Wahr, wenn `raw` eine gültige Liste ist (Schnappschuss aus dem Netz): nichts Unlesbares, nicht zu viele. */
export function isValidKisten(raw: unknown): raw is KistenInhalt {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > KISTEN_MAX) return false;
  return entries.every(([key, value]) => parseKistenKey(key) !== null && Array.isArray(value) && value.length <= KISTEN_SLOTS && value.every((s) => slotOf(s) !== undefined));
}

export function kistenCount(kisten: KistenInhalt | undefined): number {
  return kisten ? Object.keys(kisten).length : 0;
}

export type KistenLocalResult = { ok: true; kisten: KistenInhalt; beutel: Beutel } | { ok: false; reason: IntentRefusal };

/**
 * Umlagern allein (kein Raum, Behälter `authority: 'local'`): wendet den Vorschlag mit `applyIntent` auf Beutel und Kiste an.
 * Der Beutel gibt und nimmt, nichts entsteht und nichts verschwindet.
 */
export function applyKistenLocal(kisten: KistenInhalt | undefined, key: string, beutel: Beutel, intent: HudIntent): KistenLocalResult {
  const containers = {
    [BEUTEL_ID]: beutelToContainer(beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }),
    [KISTENBLOCK_ID]: containerOfSlots(kisten?.[key], 'local'),
  };
  const result = applyIntent(containers, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, { seq: 0, by: 'ich', base: {}, intent }, { sound: true });
  if (!result.ok) return { ok: false, reason: result.reason };
  const kiste = result.containers[KISTENBLOCK_ID]!;
  return {
    ok: true,
    kisten: withKiste(kisten, key, slotsOfContainer(kiste)),
    beutel: containerToBeutel(result.containers[BEUTEL_ID]!, beutel) as Beutel,
  };
}

/** Stapel für die Anzeige. */
export function stacksOf(slots: KisteSlots | null | undefined): ItemStack[] {
  return (slots ?? []).filter((s): s is KisteSlot => s !== null).map((s) => ({ item: s.item, count: s.count }));
}
