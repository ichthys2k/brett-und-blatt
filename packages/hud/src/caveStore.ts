import { CAVE_CELLS, caveKnown, caveMerge, caveSet, newCaveSection, type CaveSection } from './light/caveMap';
import { FULL_REGION_TILES } from './light/fullMap';

/*
 * Aufgedeckte Höhlenabschnitte einer Welt: im Speicher, dauerhaft in IndexedDB (nur auf diesem Gerät, nichts geht an den
 * Server). Geladen wird regionsweise, sobald jemand hinsieht. `world` ist derselbe Schlüssel wie beim Kartenbuch.
 */

const DB = 'brett-und-blatt-karte-hoehlen';
const STORE = 'abschnitte';
const FLUSH_MS = 2000;

interface Stored extends CaveSection {
  world: string;
  cx: number;
  cz: number;
  cy: number;
}

let opening: Promise<IDBDatabase | null> | null = null;

function database(): Promise<IDBDatabase | null> {
  opening ??= new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE, { keyPath: ['world', 'cx', 'cz', 'cy'] });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

const keyOf = (cx: number, cz: number): string => `${cx},${cz}`;
const regionOf = (c: number): number => Math.floor(c / FULL_REGION_TILES);

/** Löscht alle Welten eines Kartenbuchs (Schlüssel `<Kennung>|…`); `false`, wenn es nicht gelang. */
export async function purgeCaveBook(bookId: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return true;
  const db = await database();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = transaction.onabort = () => resolve(false);
      transaction.objectStore(STORE).delete(IDBKeyRange.bound([`${bookId}|`], [`${bookId}|\uffff`]));
    } catch {
      resolve(false);
    }
  });
}

export class CaveBook {
  /** Spalte → Ebene → Abschnitt. */
  private readonly columns = new Map<string, Map<number, CaveSection>>();
  private readonly columnVersions = new Map<string, number>();
  private readonly regions = new Map<string, number>();
  private readonly loads = new Map<string, Promise<void>>();
  private readonly dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private cleared = false;
  private last: Map<number, CaveSection> | undefined;
  private lastX = 0;
  private lastZ = 0;
  version = 0;

  constructor(readonly world: string) {}

  private touch(cx: number, cz: number): void {
    const column = keyOf(cx, cz);
    this.columnVersions.set(column, (this.columnVersions.get(column) ?? 0) + 1);
    const region = keyOf(regionOf(cx), regionOf(cz));
    this.regions.set(region, (this.regions.get(region) ?? 0) + 1);
    this.version += 1;
  }

  regionVersion = (rx: number, rz: number): number => {
    const key = keyOf(rx, rz);
    const have = this.regions.get(key);
    if (have !== undefined) return have;
    this.regions.set(key, 0);
    void this.load(rx, rz);
    return 0;
  };

  columnVersion = (cx: number, cz: number): number => this.columnVersions.get(keyOf(cx, cz)) ?? 0;

  /** Blockart an einer Weltzelle, `-1` = nie gesehen. */
  cell = (x: number, y: number, z: number): number => {
    // Die Zeichnung fragt Zelle um Zelle derselben Spalte: den letzten Zugriff merken.
    const cx = x >> 4;
    const cz = z >> 4;
    if (cx !== this.lastX || cz !== this.lastZ || !this.last) {
      this.last = this.columns.get(keyOf(cx, cz));
      this.lastX = cx;
      this.lastZ = cz;
    }
    const s = this.last?.get(y >> 4);
    if (!s) return -1;
    const i = (x & 15) | ((z & 15) << 4) | ((y & 15) << 8);
    return caveKnown(s, i) ? s.blocks[i]! : -1;
  };

  private section(cx: number, cy: number, cz: number): CaveSection {
    const key = keyOf(cx, cz);
    let column = this.columns.get(key);
    if (!column) this.columns.set(key, (column = new Map()));
    let s = column.get(cy);
    if (!s) column.set(cy, (s = newCaveSection()));
    return s;
  }

  /** Übernimmt gesehene Zellen (`x, y, z, Blockart, …`); `true`, wenn sich etwas geändert hat. */
  reveal(cells: readonly number[]): boolean {
    const changed = new Set<string>();
    for (let n = 0; n < cells.length; n += 4) {
      const [x, y, z] = [cells[n]!, cells[n + 1]!, cells[n + 2]!];
      const [cx, cy, cz] = [x >> 4, y >> 4, z >> 4];
      // Erst Gespeichertes holen, sonst überschriebe das Schreiben einen ungeladenen Abschnitt.
      this.regionVersion(regionOf(cx), regionOf(cz));
      const i = (x & 15) | ((z & 15) << 4) | ((y & 15) << 8);
      if (i < CAVE_CELLS && caveSet(this.section(cx, cy, cz), i, cells[n + 3]!)) changed.add(`${cx},${cz},${cy}`);
    }
    if (changed.size === 0) return false;
    for (const key of changed) {
      this.dirty.add(key);
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      this.touch(cx, cz);
    }
    this.timer ??= setTimeout(() => void this.flush(), FLUSH_MS);
    return true;
  }

  private take(stored: readonly Stored[]): void {
    for (const t of stored) {
      const have = this.columns.get(keyOf(t.cx, t.cz))?.get(t.cy);
      caveMerge(have ?? this.section(t.cx, t.cy, t.cz), t);
      this.touch(t.cx, t.cz);
    }
  }

  private load(rx: number, rz: number): Promise<void> {
    const key = keyOf(rx, rz);
    let loading = this.loads.get(key);
    if (loading) return loading;
    loading = database().then((db) => {
      if (!db || this.cleared) return;
      return new Promise<void>((resolve) => {
        try {
          const transaction = db.transaction(STORE);
          transaction.oncomplete = () => resolve();
          transaction.onerror = transaction.onabort = () => resolve();
          const store = transaction.objectStore(STORE);
          const cz0 = rz * FULL_REGION_TILES;
          for (let cx = rx * FULL_REGION_TILES; cx < (rx + 1) * FULL_REGION_TILES; cx += 1) {
            const request = store.getAll(IDBKeyRange.bound([this.world, cx, cz0], [this.world, cx, cz0 + FULL_REGION_TILES - 1, []]));
            request.onsuccess = () => {
              if (!this.cleared) this.take(request.result as Stored[]);
            };
          }
        } catch {
          resolve();
        }
      });
    });
    this.loads.set(key, loading);
    return loading;
  }

  /** Alles Gespeicherte holen (für die Liste der entdeckten Ebenen). */
  async loadAll(): Promise<void> {
    const db = await database();
    if (!db || this.cleared) return;
    const keys = await new Promise<IDBValidKey[]>((resolve) => {
      try {
        const request = db.transaction(STORE).objectStore(STORE).getAllKeys(IDBKeyRange.bound([this.world], [this.world, []]));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    const regions = new Set(keys.map((k) => keyOf(regionOf((k as [string, number, number])[1]), regionOf((k as [string, number, number])[2]))));
    await Promise.all(
      [...regions].map((key) => {
        const [rx, rz] = key.split(',').map(Number) as [number, number];
        if (!this.regions.has(key)) this.regions.set(key, 0);
        return this.load(rx, rz);
      }),
    );
  }

  *sections(): Iterable<readonly [number, number, number, CaveSection]> {
    for (const [key, column] of this.columns) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      for (const [cy, s] of column) yield [cx, cy, cz, s];
    }
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.dirty.size === 0) return;
    const keys = [...this.dirty];
    this.dirty.clear();
    // Erst wenn die Region gelesen ist, enthält der Abschnitt auch das früher Gesehene.
    await Promise.all(keys.map((key) => this.load(...(key.split(',').slice(0, 2).map((c) => regionOf(Number(c))) as [number, number]))));
    const db = await database();
    if (!db || this.cleared) return;
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      for (const key of keys) {
        const [cx, cz, cy] = key.split(',').map(Number) as [number, number, number];
        const s = this.columns.get(keyOf(cx, cz))?.get(cy);
        if (s) store.put({ world: this.world, cx, cz, cy, known: s.known, blocks: s.blocks } satisfies Stored);
      }
    } catch {
      // Speicher voll oder gesperrt: bleibt im Arbeitsspeicher.
    }
  }

  async clear(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.columns.clear();
    this.last = undefined;
    this.columnVersions.clear();
    this.dirty.clear();
    this.cleared = true;
    for (const [key, v] of this.regions) this.regions.set(key, v + 1);
    this.version += 1;
    const db = await database();
    if (!db) return;
    try {
      db.transaction(STORE, 'readwrite').objectStore(STORE).delete(IDBKeyRange.bound([this.world], [this.world, []]));
    } catch {
      // nichts zu tun
    }
  }
}
