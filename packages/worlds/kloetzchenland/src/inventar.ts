import { initialSlots, parseSlots, type SlotLayout } from '@brett-und-blatt/hud/light';
import { inventoryWritable, loadWorldInventory, onInventoryBookChange, saveWorldInventory } from '@brett-und-blatt/hud/store';
import { KLOETZCHEN_HUD, isSurvivalItem, isSword } from './hud';
import { VITALS_KEY, freshVitals, parseVitals, serializeVitals, type Vitals } from './mut';
import { ITEM_BLOCK, ITEM_KEYS, KREISLAUF_STORAGE_KEY, parseKreislauf, serializeKreislauf, type Beutel, type ItemKey, type KreislaufState } from './kreislauf';

/*
 * Beutel von Klötzchenland im Pass-Block `inventar` (HUD H0, #1803). Der Beutel liegt nicht mehr unter
 * `brett-und-blatt:kloetzchenland:kreislauf`, sondern im Inventarbuch des Passes (`@brett-und-blatt/hud/store`); dort
 * bleiben nur die Zielzähler (`gesammelt`, `gebastelt`, `gesetzt`). Ein alter Beutel (`v: 1`) wird einmal übernommen.
 */

export const WORLD_ID = 'kloetzchenland';

/** Gleicher Bestand (Arten mit 0 zählen wie fehlende). */
export function sameBeutel(a: Beutel, b: Beutel): boolean {
  return ITEM_KEYS.every((k) => (a[k] ?? 0) === (b[k] ?? 0));
}

function readKreislauf(): KreislaufState {
  try {
    return parseKreislauf(window.localStorage.getItem(KREISLAUF_STORAGE_KEY));
  } catch {
    return parseKreislauf(null);
  }
}

/** Schreibt die Zielzähler; der Beutel steht dort leer (er lebt im Inventarbuch). */
export function saveKreislaufStats(state: KreislaufState): void {
  try {
    window.localStorage.setItem(KREISLAUF_STORAGE_KEY, serializeKreislauf({ ...state, beutel: {} }));
  } catch {
    // Speicher voll oder gesperrt: die Zähler leben dann nur bis zum Neuladen
  }
}

/** Liest den Kreislauf: Zielzähler aus dem alten Schlüssel, Beutel aus dem Inventarbuch (alter Beutel wird übernommen). */
export function loadKreislaufWithInventory(): KreislaufState {
  const stored = readKreislauf();
  const legacy = stored.beutel;
  if (Object.values(legacy).some((n) => (n ?? 0) > 0)) {
    // Ein Gast übernimmt nichts (seine Daten verschwinden beim Wechsel); der alte Beutel bleibt für den nächsten Pass liegen.
    if (!inventoryWritable()) return stored;
    // Einmalige Übernahme: die alten Funde kommen als Zugang dieses Geräts ins Inventarbuch, der alte Beutel wird geleert.
    saveWorldInventory(WORLD_ID, {}, legacy);
    saveKreislaufStats(stored);
  }
  return { ...stored, beutel: loadWorldInventory(WORLD_ID, ITEM_KEYS) };
}

/** Trägt eine Änderung des Beutels ein (Unterschied vorher → nachher) und schreibt die Zielzähler. */
export function saveKreislaufWithInventory(before: KreislaufState, after: KreislaufState): void {
  // Ein Gast zeichnet nichts auf (#558): sein Beutel lebt nur bis zum Neuladen.
  if (!inventoryWritable()) return;
  if (!sameBeutel(before.beutel, after.beutel)) saveWorldInventory(WORLD_ID, before.beutel, after.beutel);
  saveKreislaufStats(after);
}

/** Meldet einen neuen Beutel, wenn das Inventarbuch von außen kommt (Abgleich, anderer Tab); liefert die Abmeldung. */
export function onBeutelChange(listener: (beutel: Beutel) => void): () => void {
  return onInventoryBookChange(() => listener(loadWorldInventory(WORLD_ID, ITEM_KEYS)));
}

/** Gespeicherter Beutel dieses Passes; `null` beim Gast, dessen Beutel nur im Arbeitsspeicher lebt. */
export function storedBeutel(): Beutel | null {
  return inventoryWritable() ? loadWorldInventory(WORLD_ID, ITEM_KEYS) : null;
}

/*
 * Belegung der Schnellleiste (HUD H1, #1804): neun virtuelle Plätze, die aus dem Beutel zählen (`Hotbar.editable`). Das Kind
 * legt im Beutelfenster Gegenstände auf Plätze; die Belegung gilt je Gerät (wie ein Layout, kein Pass-Block).
 */

export const LEISTE_KEY = 'brett-und-blatt:kloetzchenland:leiste';

/** Gegenstände, die als Block gesetzt werden können (nur sie dürfen auf die Leiste). */
export const LEISTE_ITEMS: readonly ItemKey[] = ITEM_KEYS.filter((k) => ITEM_BLOCK[k] !== undefined);

/** Blöcke und Schwerter; `ueberleben` (#2230): auch übrige Ausrüstung und Essen, damit man sie in die Hand nimmt. */
export function isLeisteItem(item: string, ueberleben = false): item is ItemKey {
  return (LEISTE_ITEMS as readonly string[]).includes(item) || isSword(item) || (ueberleben && isSurvivalItem(item) && item !== 'pfeil' && item !== 'broesel' && !item.startsWith('andenken-'));
}

/** Grundbelegung aus der HudSpec (`KLOETZCHEN_HUD.hotbars[0]`). */
export const DEFAULT_LEISTE: readonly ItemKey[] = (KLOETZCHEN_HUD.hotbars[0]?.slots ?? []).flatMap((s) => (s?.kind === 'item' && isLeisteItem(s.item) ? [s.item] : []));

/** Belegung der neun Plätze; `null` ist ein leerer Platz. */
export type Leiste = readonly (ItemKey | null)[];

/** Liest eine gespeicherte Belegung; Unbekanntes, Doppeltes und falsche Längen fallen auf die Grundbelegung zurück. */
export function parseLeiste(raw: string | null, ueberleben = false): (ItemKey | null)[] {
  try {
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(list) && list.length === DEFAULT_LEISTE.length && list.every((x) => x === null || (typeof x === 'string' && isLeisteItem(x, ueberleben)))) {
      const filled = list.filter((x) => x !== null);
      if (new Set(filled).size === filled.length) return list as (ItemKey | null)[];
    }
  } catch {
    // kaputter Stand: Grundbelegung
  }
  return [...DEFAULT_LEISTE];
}

/** Legt `item` auf Platz `index`; liegt es schon woanders, tauschen die beiden Plätze (nichts doppelt, nichts geht verloren). */
export function assignLeiste(leiste: Leiste, index: number, item: ItemKey): (ItemKey | null)[] {
  const next = [...leiste];
  if (index < 0 || index >= next.length) return next;
  const old = next.indexOf(item);
  if (old >= 0) next[old] = next[index]!;
  next[index] = item;
  return next;
}

/** Tauscht zwei Plätze, auch mit einem leeren. */
export function swapLeiste(leiste: Leiste, a: number, b: number): (ItemKey | null)[] {
  const next = [...leiste];
  if (a < 0 || b < 0 || a >= next.length || b >= next.length) return next;
  [next[a], next[b]] = [next[b]!, next[a]!];
  return next;
}

/** Leert einen Platz; der Gegenstand bleibt im Beutel. */
export function clearLeiste(leiste: Leiste, index: number): (ItemKey | null)[] {
  return leiste.map((item, i) => (i === index ? null : item));
}

/** Im Überlebensmodus eine eigene Belegung, damit die gewohnte (nur Blöcke) unberührt bleibt; anfangs gleicht sie ihr. */
export const LEISTE_KEY_UEBERLEBEN = `${LEISTE_KEY}-ueberleben`;

export function loadLeiste(ueberleben = false): (ItemKey | null)[] {
  try {
    const own = ueberleben ? window.localStorage.getItem(LEISTE_KEY_UEBERLEBEN) : null;
    return own ? parseLeiste(own, true) : parseLeiste(window.localStorage.getItem(LEISTE_KEY));
  } catch {
    return [...DEFAULT_LEISTE];
  }
}

export function saveLeiste(leiste: Leiste, ueberleben = false): void {
  try {
    window.localStorage.setItem(ueberleben ? LEISTE_KEY_UEBERLEBEN : LEISTE_KEY, JSON.stringify(leiste));
  } catch {
    // Speicher gesperrt: die Belegung gilt bis zum Neuladen
  }
}

/** Mut und Hunger des Überlebensmodus (#2230): je Gerät; ein Gast zeichnet nichts auf. */
export function loadVitals(): Vitals {
  try {
    return parseVitals(window.localStorage.getItem(VITALS_KEY));
  } catch {
    return freshVitals();
  }
}

export function saveVitals(v: Vitals): void {
  if (!inventoryWritable()) return;
  try {
    window.localStorage.setItem(VITALS_KEY, serializeVitals(v));
  } catch {
    // Speicher gesperrt: gilt bis zum Neuladen
  }
}

/**
 * Aufteilung des Beutels auf echte Plätze (Leiste und Beutel, Stapel wie in Minecraft), je Gerät. Der Bestand bleibt im
 * Inventarbuch des Passes; fehlt diese Aufteilung, entsteht sie neu aus der alten Leistenbelegung (die bleibt liegen, damit
 * eine ältere Fassung weiterläuft).
 */
export const PLAETZE_KEY = 'brett-und-blatt:kloetzchenland:plaetze';

export function loadPlaetze(beutel: Beutel, ueberleben = false): SlotLayout {
  try {
    const stored = parseSlots(window.localStorage.getItem(PLAETZE_KEY), KLOETZCHEN_HUD.items);
    if (stored) return stored;
  } catch {
    // Speicher gesperrt: neu aufteilen
  }
  return initialSlots(loadLeiste(ueberleben), beutel, KLOETZCHEN_HUD.items);
}

export function savePlaetze(slots: SlotLayout): void {
  // Ein Gast zeichnet nichts auf (#558).
  if (!inventoryWritable()) return;
  try {
    window.localStorage.setItem(PLAETZE_KEY, JSON.stringify(slots));
  } catch {
    // Speicher gesperrt: die Aufteilung gilt bis zum Neuladen
  }
}
