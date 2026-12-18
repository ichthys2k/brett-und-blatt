import { inventoryWritable, loadWorldInventory, onInventoryBookChange, saveWorldInventory } from '@brett-und-blatt/hud/store';
import { ITEM_KEYS, KREISLAUF_STORAGE_KEY, parseKreislauf, serializeKreislauf, type Beutel, type KreislaufState } from './kreislauf';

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
