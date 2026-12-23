import { sameTerrainTile, type TerrainTile } from './light/terrainMap';

/*
 * Erkundete Kacheln einer Welt: im Speicher als Karte, dauerhaft in IndexedDB (nur auf diesem Gerät, nichts geht an
 * den Server). Ferne Chunks verwirft die Welt, die Kacheln bleiben. Ohne IndexedDB gilt die Karte bis zum Neuladen.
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

export class TerrainTileBook {
  private readonly tiles = new Map<string, TerrainTile>();
  private readonly dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private cleared = false;
  /** Wächst mit jeder Änderung; die Zeichnung vergleicht nur diese Zahl. */
  version = 0;
  readonly ready: Promise<void>;

  constructor(readonly world: string) {
    this.ready = this.load();
  }

  private async load(): Promise<void> {
    const db = await database();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const request = db.transaction(STORE).objectStore(STORE).getAll(range(this.world));
        request.onsuccess = () => {
          if (!this.cleared) {
            for (const t of request.result as StoredTile[]) {
              const key = keyOf(t.cx, t.cz);
              // Frisch Gesehenes hat Vorrang vor dem Gespeicherten.
              if (!this.tiles.has(key)) this.tiles.set(key, { blocks: t.blocks, heights: t.heights, depth: t.depth });
            }
            this.version += 1;
          }
          resolve();
        };
        request.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  get size(): number {
    return this.tiles.size;
  }

  tile = (cx: number, cz: number): TerrainTile | undefined => this.tiles.get(keyOf(cx, cz));

  /** Übernimmt eine Kachel; `false`, wenn sie sich nicht geändert hat. */
  put(cx: number, cz: number, tile: TerrainTile): boolean {
    const key = keyOf(cx, cz);
    const have = this.tiles.get(key);
    if (have && sameTerrainTile(have, tile)) return false;
    this.tiles.set(key, tile);
    this.dirty.add(key);
    this.version += 1;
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
