import { ID_PATTERN, POUCH_MAX, type ItemId } from './items';

/*
 * Pass-Block `inventar` (Entscheidung 4 in docs/spiele/hud-inventar.md, H0 #1803): Das Inventar wandert mit dem Spielerpass.
 *
 * Gespeichert wird kein Bestand, sondern je Bereich und Gerät ein Kassenbuch mit nur wachsenden Zählern („bekommen“ und
 * „abgegeben“ je Art), wie beim Hof und bei Brezelbach. Der Bestand ist die Summe über alle Geräte. Dadurch ist das
 * Zusammenführen kommutativ, assoziativ und idempotent (je Zähler das Maximum), und nichts geht verloren: Was ein Gerät
 * gefunden hat, kommt auf jedem anderen an, auch wenn beide gleichzeitig spielen.
 *
 * Bereiche: jede Welt hat ihren eigenen (Welt-id); Gegenstände mit einer gemeinsamen Kennung (`SHARED_ITEMS`) liegen im Bereich
 * `gemeinsam` und gelten in jeder Welt, die sie führt. Der Block bleibt beim Pass (verschlüsselt, Server sieht nichts) und geht
 * weder an Lehrkraft noch an Familie.
 */

export const INVENTORY_BOOK_VERSION = 1;
/** Bereich der weltübergreifenden Gegenstände. */
export const SHARED_SCOPE = 'gemeinsam';

/**
 * Gemeinsame Item-Kennungen: Grundstoffe, die in mehreren Welten dasselbe bedeuten. Eine Welt, die einen Gegenstand mit
 * einer dieser Kennungen führt, muss ihn genau so nennen (`hudContractChecks`); wer eine eigene Sorte braucht, wählt eine
 * eigene Kennung (z. B. `holz-zauber`). Neue Einträge nur hinten anfügen, nie umbenennen.
 */
export const SHARED_ITEMS: readonly { id: ItemId; name: string }[] = [
  { id: 'holz', name: 'Holz' },
  { id: 'stein', name: 'Stein' },
  { id: 'erde', name: 'Erde' },
  { id: 'sand', name: 'Sand' },
  { id: 'schnee', name: 'Schnee' },
  { id: 'laub', name: 'Laub' },
  { id: 'zweig', name: 'Zweig' },
  { id: 'planken', name: 'Planken' },
  { id: 'backstein', name: 'Backstein' },
  { id: 'glas', name: 'Glas' },
  { id: 'erz', name: 'Erz' },
];

const SHARED_IDS = new Set(SHARED_ITEMS.map((s) => s.id));

export function isSharedItem(item: ItemId): boolean {
  return SHARED_IDS.has(item);
}

/** Bereich, in dem eine Art einer Welt gezählt wird. */
export function inventoryScope(world: string, item: ItemId): string {
  return isSharedItem(item) ? SHARED_SCOPE : world;
}

export interface InventoryLedger {
  /** Bekommen je Art; wächst nur. */
  got: Record<ItemId, number>;
  /** Abgegeben (verbaut, verbraucht) je Art; wächst nur. */
  used: Record<ItemId, number>;
}

export interface InventoryBook {
  v: 1;
  /** Bereich (Welt-id oder `gemeinsam`) → Gerät → Kassenbuch. */
  scopes: Record<string, Record<string, InventoryLedger>>;
}

const SCOPE_PATTERN = /^[a-z0-9-]{1,40}$/;
const DEVICE_PATTERN = /^[\w-]{1,60}$/;
const MAX_SCOPES = 64;
const MAX_DEVICES = 64;
const MAX_ITEMS = 300;
const MAX_COUNTER = 1_000_000_000;

export function emptyInventoryBook(): InventoryBook {
  return { v: INVENTORY_BOOK_VERSION, scopes: {} };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function cleanCounters(raw: unknown): Record<ItemId, number> {
  const out: Record<ItemId, number> = {};
  if (!isRecord(raw)) return out;
  for (const [item, v] of Object.entries(raw).slice(0, MAX_ITEMS)) {
    if (!ID_PATTERN.test(item) || typeof v !== 'number' || !Number.isFinite(v)) continue;
    const n = Math.min(MAX_COUNTER, Math.max(0, Math.floor(v)));
    if (n > 0) out[item] = n;
  }
  return out;
}

/** Macht aus beliebigen gespeicherten Daten ein gültiges Inventarbuch; Unbekanntes fällt weg. */
export function sanitizeInventoryBook(raw: unknown): InventoryBook {
  const out = emptyInventoryBook();
  if (!isRecord(raw) || !isRecord(raw.scopes)) return out;
  for (const [scope, devices] of Object.entries(raw.scopes).slice(0, MAX_SCOPES)) {
    if (!SCOPE_PATTERN.test(scope) || !isRecord(devices)) continue;
    const clean: Record<string, InventoryLedger> = {};
    for (const [device, ledger] of Object.entries(devices).slice(0, MAX_DEVICES)) {
      if (!DEVICE_PATTERN.test(device) || !isRecord(ledger)) continue;
      const got = cleanCounters(ledger.got);
      const used = cleanCounters(ledger.used);
      if (Object.keys(got).length > 0 || Object.keys(used).length > 0) clean[device] = { got, used };
    }
    if (Object.keys(clean).length > 0) out.scopes[scope] = clean;
  }
  return out;
}

function mergeCounters(a: Record<ItemId, number> = {}, b: Record<ItemId, number> = {}): Record<ItemId, number> {
  const out: Record<ItemId, number> = {};
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) out[k] = Math.max(a[k] ?? 0, b[k] ?? 0);
  return out;
}

/** Führt zwei Inventarbücher zusammen: je Bereich, Gerät und Zähler das Maximum. Kommutativ, assoziativ, idempotent. */
export function mergeInventoryBooks(a: InventoryBook, b: InventoryBook): InventoryBook {
  const out = emptyInventoryBook();
  for (const scope of [...new Set([...Object.keys(a.scopes), ...Object.keys(b.scopes)])].sort()) {
    const da = a.scopes[scope] ?? {};
    const db = b.scopes[scope] ?? {};
    const devices: Record<string, InventoryLedger> = {};
    for (const device of [...new Set([...Object.keys(da), ...Object.keys(db)])].sort()) {
      devices[device] = { got: mergeCounters(da[device]?.got, db[device]?.got), used: mergeCounters(da[device]?.used, db[device]?.used) };
    }
    out.scopes[scope] = devices;
  }
  return out;
}

function canonical(book: InventoryBook): string {
  return JSON.stringify(mergeInventoryBooks(book, emptyInventoryBook()));
}

export function sameInventoryBook(a: InventoryBook, b: InventoryBook): boolean {
  return canonical(a) === canonical(b);
}

/** Rohsumme (bekommen minus abgegeben über alle Geräte) einer Art in einem Bereich; kann nach gleichzeitigem Verbrauch unter 0 liegen. */
function rawBalance(book: InventoryBook, scope: string, item: ItemId): number {
  let sum = 0;
  for (const ledger of Object.values(book.scopes[scope] ?? {})) sum += (ledger.got[item] ?? 0) - (ledger.used[item] ?? 0);
  return sum;
}

/** Bestand je Art für eine Welt (0..`POUCH_MAX`); Arten ohne Bestand fehlen. */
export function inventoryBalance(book: InventoryBook, world: string, items: readonly ItemId[]): Record<ItemId, number> {
  const out: Record<ItemId, number> = {};
  for (const item of items) {
    const n = Math.min(POUCH_MAX, Math.max(0, rawBalance(book, inventoryScope(world, item), item)));
    if (n > 0) out[item] = n;
  }
  return out;
}

/**
 * Trägt den Unterschied zweier Bestände (vorher, nachher) als Kassenbuch-Einträge dieses Geräts ein. Lag die Rohsumme nach
 * gleichzeitigem Verbrauch auf zwei Geräten unter 0, gleicht dieses Gerät das zuerst aus, damit neue Funde sofort zählen.
 */
export function recordInventoryChange(
  book: InventoryBook,
  world: string,
  device: string,
  before: Readonly<Partial<Record<ItemId, number>>>,
  after: Readonly<Partial<Record<ItemId, number>>>,
): InventoryBook {
  if (!DEVICE_PATTERN.test(device)) return book;
  let next: InventoryBook | null = null;
  for (const item of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!ID_PATTERN.test(item)) continue;
    const delta = Math.trunc((after[item] ?? 0) - (before[item] ?? 0));
    if (!Number.isFinite(delta) || delta === 0) continue;
    next ??= { v: INVENTORY_BOOK_VERSION, scopes: { ...book.scopes } };
    const scope = inventoryScope(world, item);
    const devices = { ...(next.scopes[scope] ?? {}) };
    const old = devices[device] ?? { got: {}, used: {} };
    const ledger: InventoryLedger = { got: { ...old.got }, used: { ...old.used } };
    devices[device] = ledger;
    next.scopes[scope] = devices;
    const debt = -Math.min(0, rawBalance(next, scope, item));
    if (debt > 0) ledger.got[item] = Math.min(MAX_COUNTER, (ledger.got[item] ?? 0) + debt);
    if (delta > 0) ledger.got[item] = Math.min(MAX_COUNTER, (ledger.got[item] ?? 0) + delta);
    else ledger.used[item] = Math.min(MAX_COUNTER, (ledger.used[item] ?? 0) - delta);
  }
  return next ?? book;
}
