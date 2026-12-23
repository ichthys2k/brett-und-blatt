import { FULL_REGION_TILES } from './light/fullMap';
import { sameTerrainTile, type TerrainTile } from './light/terrainMap';

/*
 * Erkundete Kacheln einer Welt: im Speicher als Karte, dauerhaft in IndexedDB (nur auf diesem Gerät, nichts geht an
 * den Server). Ferne Chunks verwirft die Welt, die Kacheln bleiben. Ohne IndexedDB gilt die Karte bis zum Neuladen.
 * Geladen wird erst, was jemand ansieht, in Regionen aus 16×16 Kacheln. `world` ist der ganze Schlüssel einer
 * Kartenschicht (spätere Höhenebenen hängen ihre Kennung an).
 */

const DB = 'brett-und-blatt-karte';
const STORE = 'kacheln';
const FLUSH_MS = 2000;

interface StoredTile extends TerrainTile {
  world: string;
  cx: number;
  cz: number;
}

let opening: Promise<IDBDatabase | null> | null = null;

function database(): Promise<IDBDatabase | null> {
  opening ??= new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE, { keyPath: ['world', 'cx', 'cz'] });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

const range = (world: string): IDBKeyRange => IDBKeyRange.bound([world], [world, []]);
const keyOf = (cx: number, cz: number): string => `${cx},${cz}`;
const regionOf = (c: number): number => Math.floor(c / FULL_REGION_TILES);

/** Löscht alle Welten eines Kartenbuchs (Schlüssel `<Kennung>|…`); `false`, wenn es nicht gelang. */
export async function purgeTerrainBook(bookId: string): Promise<boolean> {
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

export class TerrainTileBook {
  private readonly tiles = new Map<string, TerrainTile>();
  private readonly dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private cleared = false;
  /** Wächst mit jeder Änderung; die Zeichnung vergleicht nur diese Zahl. */
  version = 0;
  /** Stand je angefragter Region; wächst mit jeder Änderung darin. */
  private readonly regions = new Map<string, number>();
  readonly ready: Promise<void>;

  constructor(readonly world: string) {
    this.ready = database().then(() => undefined);
  }

  /** Stand einer Region; beim ersten Fragen wird sie nachgeladen. */
  regionVersion(rx: number, rz: number): number {
    const key = keyOf(rx, rz);
    const have = this.regions.get(key);
    if (have !== undefined) return have;
    this.regions.set(key, 0);
    void this.load(rx, rz);
    return 0;
  }

  private touch(cx: number, cz: number): void {
    const key = keyOf(regionOf(cx), regionOf(cz));
    this.regions.set(key, (this.regions.get(key) ?? 0) + 1);
    // Die Schattierung der Region darunter hängt an der untersten Zeile.
    if (regionOf(cz + 1) !== regionOf(cz)) {
      const south = keyOf(regionOf(cx), regionOf(cz + 1));
      const have = this.regions.get(south);
      if (have !== undefined) this.regions.set(south, have + 1);
    }
    this.version += 1;
  }

  private async load(rx: number, rz: number): Promise<void> {
    const db = await database();
    if (!db || this.cleared) return;
    try {
      const transaction = db.transaction(STORE);
      const store = transaction.objectStore(STORE);
      const cz0 = rz * FULL_REGION_TILES;
      for (let cx = rx * FULL_REGION_TILES; cx < (rx + 1) * FULL_REGION_TILES; cx += 1) {
        const request = store.getAll(IDBKeyRange.bound([this.world, cx, cz0], [this.world, cx, cz0 + FULL_REGION_TILES - 1]));
        request.onsuccess = () => {
          if (this.cleared) return;
          for (const t of request.result as StoredTile[]) {
            const key = keyOf(t.cx, t.cz);
            // Frisch Gesehenes hat Vorrang vor dem Gespeicherten.
            if (this.tiles.has(key)) continue;
            this.tiles.set(key, { blocks: t.blocks, heights: t.heights, depth: t.depth });
            this.touch(t.cx, t.cz);
          }
        };
      }
    } catch {
      // nicht lesbar: die Region bleibt Pergament
    }
  }

  get size(): number {
    return this.tiles.size;
  }

  tile = (cx: number, cz: number): TerrainTile | undefined => {
    this.regionVersion(regionOf(cx), regionOf(cz));
    return this.tiles.get(keyOf(cx, cz));
  };

  /** Übernimmt eine Kachel; `false`, wenn sie sich nicht geändert hat. */
  put(cx: number, cz: number, tile: TerrainTile): boolean {
    const key = keyOf(cx, cz);
    const have = this.tiles.get(key);
    if (have && sameTerrainTile(have, tile)) return false;
    this.tiles.set(key, tile);
    this.dirty.add(key);
    this.touch(cx, cz);
    this.timer ??= setTimeout(() => void this.flush(), FLUSH_MS);
    return true;
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.dirty.size === 0) return;
    const entries = [...this.dirty].map((key): StoredTile => {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      return { world: this.world, cx, cz, ...this.tiles.get(key)! };
    });
    this.dirty.clear();
    const db = await database();
    if (!db) return;
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      for (const entry of entries) store.put(entry);
    } catch {
      // Speicher voll oder gesperrt: Die Karte bleibt im Arbeitsspeicher.
    }
  }

  /** Vergisst alles Erkundete dieser Welt (Welt zurückgesetzt). */
  async clear(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.tiles.clear();
    this.dirty.clear();
    this.cleared = true;
    for (const [key, v] of this.regions) this.regions.set(key, v + 1);
    this.version += 1;
    const db = await database();
    if (!db) return;
    try {
      db.transaction(STORE, 'readwrite').objectStore(STORE).delete(range(this.world));
    } catch {
      // nichts zu tun
    }
  }
}
