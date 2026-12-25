import {
  applyIntent,
  beutelToContainer,
  containerToBeutel,
  createContainer,
  type Container,
  type HudIntent,
  type IntentRefusal,
} from '@brett-und-blatt/hud/light';
import { inventoryWritable } from '@brett-und-blatt/hud/store';
import { BEUTEL_ID, EIGENE_KISTE_ID, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS } from './hud';
import type { Beutel } from './kreislauf';
import { NUR_IM_BEUTEL } from './beute';
import { isKisteItem, type KisteSlot, type KisteSlots } from './kisten';

/*
 * Eigene Kiste (Item-System A2, #2039): ein persönlicher Behälter des Spielers, den nur er öffnet. Er wandert mit dem
 * Spielerpass (`SCOPED_KEYS`), liegt auf diesem Gerät, lebt in jeder Welt-Sitzung (auch allein und im Dorf) und
 * **verfällt nie** (anders als Weltgegenstände am Boden). Behälter mit `authority: 'local'`: Umlagern über `applyIntent`,
 * nichts entsteht und nichts geht verloren. Die gemeinsame Kiste des Raums und die Kisten als Blöcke bleiben unverändert.
 */

export const EIGENE_KISTE_KEY = 'brett-und-blatt:welt:kloetzchenland:eigene-kiste';
export const EIGENE_KISTE_SLOTS = 18;
export const EIGENE_KISTE_STACK_MAX = 99;

export function containerOfEigene(slots: KisteSlots | null | undefined): Container {
  const def = KLOETZCHEN_HUD.containers.find((c) => c.id === EIGENE_KISTE_ID)!;
  const c = createContainer(def, { kind: 'world' });
  (slots ?? []).slice(0, EIGENE_KISTE_SLOTS).forEach((s, i) => {
    if (s && s.count > 0) c.slots[i] = { item: s.item, count: s.count };
  });
  return c;
}

/** Inhalt ohne leere Plätze am Ende; alle 18 Plätze zählen (nicht nur die neun einer Kiste als Block). */
function slotsOfEigene(c: Container): (KisteSlot | null)[] {
  const out = c.slots.slice(0, EIGENE_KISTE_SLOTS).map((s) => (s ? { item: s.item, count: s.count } : null));
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

function slotOf(raw: unknown): KisteSlot | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  // Unbekannte Arten (neuerer Stand) bleiben liegen, statt die ganze Kiste zu verwerfen.
  if (typeof r.item !== 'string' || !isKisteItem(r.item)) return undefined;
  if (typeof r.count !== 'number' || !Number.isInteger(r.count) || r.count < 1 || r.count > EIGENE_KISTE_STACK_MAX) return undefined;
  return { item: r.item, count: r.count };
}

/** Liest einen gespeicherten Inhalt; Unlesbares ergibt eine leere Kiste (nie ein Absturz). */
export function parseEigeneKiste(raw: string | null): KisteSlots {
  try {
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(list) || list.length > EIGENE_KISTE_SLOTS) return [];
    const slots = list.map(slotOf);
    return slots.some((s) => s === undefined) ? [] : (slots as (KisteSlot | null)[]);
  } catch {
    return [];
  }
}

export function loadEigeneKiste(): KisteSlots {
  try {
    return parseEigeneKiste(window.localStorage.getItem(EIGENE_KISTE_KEY));
  } catch {
    return [];
  }
}

/** Speichert den Inhalt (ein Gast schreibt nichts, #558). */
export function saveEigeneKiste(slots: KisteSlots): void {
  if (!inventoryWritable()) return;
  try {
    if (slots.every((s) => s === null)) window.localStorage.removeItem(EIGENE_KISTE_KEY);
    else window.localStorage.setItem(EIGENE_KISTE_KEY, JSON.stringify(slots));
  } catch {
    // Speicher gesperrt: der Inhalt gilt bis zum Neuladen
  }
}

export type EigeneKisteResult = { ok: true; slots: KisteSlots; beutel: Beutel } | { ok: false; reason: IntentRefusal };

/** Umlagern zwischen Beutel und eigener Kiste. Der Beutel gibt und nimmt; nichts entsteht, nichts verschwindet. */
export function applyEigeneKiste(slots: KisteSlots, beutel: Beutel, intent: HudIntent): EigeneKisteResult {
  const containers = {
    [BEUTEL_ID]: beutelToContainer(beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }),
    [EIGENE_KISTE_ID]: containerOfEigene(slots),
  };
  const result = applyIntent(containers, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, { seq: 0, by: 'ich', base: {}, intent }, { sound: true });
  if (!result.ok) return { ok: false, reason: result.reason };
  const next = slotsOfEigene(result.containers[EIGENE_KISTE_ID]!);
  if (next.some((s) => s && NUR_IM_BEUTEL.includes(s.item))) return { ok: false, reason: 'filter' };
  return {
    ok: true,
    slots: next,
    beutel: containerToBeutel(result.containers[BEUTEL_ID]!, beutel) as Beutel,
  };
}
