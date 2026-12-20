import { loadWorldInventory, saveWorldInventory, inventoryWritable } from '@brett-und-blatt/hud/store';
import type { OrtAuskunft } from './dorfMarkt';

/*
 * Rätsel-Truhe und Brezelstand in der Welt Klötzchenland (Refs #1770, #1769), rein und ohne Oberfläche. Die Welt
 * (`packages/worlds/kloetzchenland/src/orte.ts`) kennt nur die Orte und ruft die Web-App; hier stehen die Auskunft zu den Orten,
 * der Zustand der Truhe aus dem Rätsel-Stand und die Belohnung. Alles bleibt je Gerät bzw. Pass lokal: kein Netzverkehr,
 * nichts im Weltstand. Die Belohnung (eine Brezel) kommt als Zugang ins Inventarbuch des Passes und liegt dann im Beutel.
 */

/** Gleiche Namen wie in der Welt (`TruhenZustand`): zu, offen (Brezel liegt drin), leer (Brezel genommen). */
export type TruheZustand = 'zu' | 'offen' | 'leer';

export const TRUHE_KEY = 'brett-und-blatt:welt:truhe';
export const WELT_ID = 'kloetzchenland';

/** Zustand der Truhe aus dem Rätsel-Stand (Kette gelöst?) und dem Merker „Brezel genommen“. */
export function truheZustand(chainDone: boolean, geholt: boolean): TruheZustand {
  if (!chainDone) return 'zu';
  return geholt ? 'leer' : 'offen';
}

export function loadTruheGeholt(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  try {
    return storage?.getItem(TRUHE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveTruheGeholt(storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(TRUHE_KEY, '1');
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen.
  }
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Auskunft zu den beiden Orten (Zeile im Ereignisband und Knöpfe); `null` für alle anderen. */
export function weltOrtAuskunft(placeId: string, truhe: TruheZustand): OrtAuskunft | null {
  if (placeId === 'truhe') {
    if (truhe === 'zu') return { text: 'Rätsel-Truhe: zugeschlossen.', actions: [{ id: 'raetsel', label: 'Rätsel öffnen' }] };
    if (truhe === 'offen') return { text: 'Rätsel-Truhe: offen, mit Mutschel!', actions: [{ id: 'nehmen', label: 'Mutschel nehmen' }, { id: 'raetsel', label: 'Rätsel ansehen' }] };
    return { text: 'Rätsel-Truhe: offen und leer.', actions: [{ id: 'raetsel', label: 'Rätsel ansehen' }] };
  }
  if (placeId === 'brezelstand') return { text: 'Mutschelstand: Die Kundschaft wartet.', actions: [{ id: 'kasse', label: 'Kasse öffnen' }] };
  return null;
}

/** Ergebnis von „Brezel nehmen“. */
export type NehmenErgebnis = 'genommen' | 'gast';

/**
 * Nimmt die Brezel aus der Truhe: eine Brezel als Zugang im Inventarbuch des aktiven Passes. Ein Gast zeichnet nichts auf (#558);
 * für ihn bleibt die Brezel in der Truhe.
 */
export function brezelNehmen(): NehmenErgebnis {
  if (!inventoryWritable()) return 'gast';
  const before = loadWorldInventory(WELT_ID, ['brezel']);
  saveWorldInventory(WELT_ID, before, { ...before, brezel: (before.brezel ?? 0) + 1 });
  saveTruheGeholt();
  return 'genommen';
}
