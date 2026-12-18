import { emptyInventoryBook, inventoryBalance, recordInventoryChange, sameInventoryBook, sanitizeInventoryBook, type InventoryBook } from './light/pass';
import type { ItemId } from './light/items';

/*
 * Speicher des Pass-Blocks `inventar` im Browser (H0 #1803). Der Schlüssel gehört zum Pass (`SCOPED_KEYS` in
 * apps/web/src/lib/passes.ts) und reist als Pass-Block `inventar` mit (apps/web/src/lib/passBlocks.ts).
 * Welten lesen und schreiben ihren Bestand über `loadWorldInventory`/`saveWorldInventory` und kennen die Web-App nicht.
 */

export const INVENTORY_KEY = 'brett-und-blatt:inventar';
/** Ereignis am `window`, wenn sich das Inventarbuch in diesem Tab ändert (auch durch den Abgleich). */
export const INVENTORY_EVENT = 'bub-inventar';
/** Gerätekennung der Zählerbücher; derselbe Schlüssel wie `deviceCounterId` der Web-App (Hof, Brezelbach). */
const DEVICE_KEY = 'brett-und-blatt:zaehler-geraet';

let fallbackDevice: string | null = null;

/** Kennung dieses Geräts für das Kassenbuch (bleibt gleich, auch beim Passwechsel). */
export function inventoryDeviceId(): string {
  try {
    const known = window.localStorage.getItem(DEVICE_KEY);
    if (known && /^[\w-]{4,60}$/.test(known)) return known;
    const fresh = `g${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    window.localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    fallbackDevice ??= 'geraet';
    return fallbackDevice;
  }
}

let cache: { raw: string | null; book: InventoryBook } | null = null;
let writable: () => boolean = () => true;

/**
 * Die Web-App sagt, ob der aktive Pass schreiben darf (ein Gast zeichnet nichts auf, #558). Welten kennen die Web-App
 * nicht; ohne diese Angabe darf jeder schreiben.
 */
export function setInventoryWritable(check: () => boolean): void {
  writable = check;
}

/** Darf der aktive Pass ins Inventarbuch schreiben? */
export function inventoryWritable(): boolean {
  try {
    return writable();
  } catch {
    return false;
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(INVENTORY_KEY);
  } catch {
    return null;
  }
}

/** Inventarbuch des aktiven Passes; kaputte oder fehlende Daten ergeben ein leeres Buch. */
export function loadInventoryBook(): InventoryBook {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.book;
  let book = emptyInventoryBook();
  try {
    book = sanitizeInventoryBook(raw ? JSON.parse(raw) : null);
  } catch {
    // kaputter Stand: leer anfangen, der Abgleich bringt den Rest zurück
  }
  cache = { raw, book };
  return book;
}

/** Schreibt das Inventarbuch und sagt es den Welten in diesem Tab (ein Gast schreibt nichts). */
export function saveInventoryBook(book: InventoryBook): void {
  if (!inventoryWritable()) return;
  if (sameInventoryBook(book, loadInventoryBook())) return;
  const raw = JSON.stringify(book);
  try {
    window.localStorage.setItem(INVENTORY_KEY, raw);
  } catch {
    // Speicher gesperrt: gilt bis zum Neuladen
  }
  cache = { raw: readRaw() ?? raw, book };
  try {
    window.dispatchEvent(new Event(INVENTORY_EVENT));
  } catch {
    // ohne Fenster (Tests): niemand hört zu
  }
}

/** Meldet Änderungen am Inventarbuch (dieser Tab und andere Tabs); liefert die Abmeldung. */
export function onInventoryBookChange(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === INVENTORY_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener(INVENTORY_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(INVENTORY_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Bestand einer Welt aus dem Inventarbuch. */
export function loadWorldInventory(world: string, items: readonly ItemId[]): Record<ItemId, number> {
  return inventoryBalance(loadInventoryBook(), world, items);
}

/** Trägt den neuen Bestand einer Welt ein (als Unterschied zum alten, für dieses Gerät). */
export function saveWorldInventory(world: string, before: Readonly<Partial<Record<ItemId, number>>>, after: Readonly<Partial<Record<ItemId, number>>>): void {
  const book = loadInventoryBook();
  const next = recordInventoryChange(book, world, inventoryDeviceId(), before, after);
  if (next !== book) saveInventoryBook(next);
}
