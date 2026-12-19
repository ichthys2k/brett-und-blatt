/*
 * Welt-Räume (WA-I1, #1844): Block-Änderungen je geändertem Chunk als kompaktes Abbild statt einer Liste
 * mit höchstens 2048 Deltas. Reine Logik ohne Anbieterbindung; den Speicher (Durable Object, Schnappschuss)
 * wählt der Adapter. Dieselbe Kodierung nutzt der lokale Speicher der Welten (Zusammenfassen älterer Deltas).
 *
 * Ein Abbild beschreibt alle 4096 Zellen eines Chunks als Lauflängen: `[anzahl, wert, anzahl, wert, …]`.
 * `wert = -1` heißt „unverändert“ (Lücke, das Gelände kommt aus dem Startwert), sonst `block | meta << 8`.
 * Fehlende Zellen am Ende gelten als unverändert. Ein Stück (`at`) beginnt bei Zelle `at` statt bei 0.
 */

/** Zellen je Chunk (16 × 16 × 16). */
export const WORLD_CHUNK_CELLS = 4096;
/** So viele geänderte Chunks hält ein Welt-Raum höchstens (512 × höchstens ≈ 32 KB). */
export const WORLD_CHUNKS_MAX = 512;
/** Ab so vielen geänderten Chunks (90 %) bekommt, wer baut, einmal einen ruhigen Hinweis. */
export const WORLD_CHUNKS_NEARLY_FULL = Math.floor(WORLD_CHUNKS_MAX * 0.9);
/** Schlüssel-Präfix im Speicher des Adapters: `chunk:<cx>,<cy>,<cz>`. */
export const WORLD_CHUNK_STORAGE_PREFIX = 'chunk:';
/** Eine Anfrage `chunk?` nennt höchstens so viele Chunks. */
export const WORLD_CHUNK_REQUEST_MAX = 32;
/** Höchstlänge der Liste in einer Antwort `chunk` (die ganze Nachricht bleibt unter 8 000 Zeichen). */
export const WORLD_CHUNK_BATCH_CHARS = 7_600;
/** Anfragen `chunk?` je Sekunde und Verbindung (Eimer mit Spitze). */
export const WORLD_CHUNK_REQUESTS_PER_SECOND = 8;
export const WORLD_CHUNK_REQUESTS_BURST = 16;

/** Lauflängen eines Chunk-Abbilds (siehe Kopf der Datei). */
export type WorldChunkRuns = number[];
/** Ein Stück eines Abbilds im Netz: Chunk, Lauflängen und erste Zelle (fehlt: 0). */
export interface WorldChunkPiece {
  c: [number, number, number];
  r: WorldChunkRuns;
  a?: number;
}
/** Hinweise des Servers an den, der baut: fast voll (90 %) bzw. voll (neue Chunks werden nicht mehr gehalten). */
export type WorldChunkNotice = 'fast-voll' | 'voll';

const CHUNK_KEY = /^(-?\d{1,3}),(\d{1,2}),(-?\d{1,3})$/;
const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export function worldChunkKey(cx: number, cy: number, cz: number): string {
  return `${cx},${cy},${cz}`;
}

export function parseWorldChunkKey(key: string): [number, number, number] | null {
  const m = CHUNK_KEY.exec(key);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Zellwert aus Block und Zustand. */
export function worldCellValue(block: number, meta = 0): number {
  return (block & 255) | ((meta & 255) << 8);
}

/** Lauflängen aus einer Zuordnung Zelle → Wert (fehlende Zellen bleiben unverändert). */
export function encodeWorldChunk(cells: ReadonlyMap<number, number>): WorldChunkRuns {
  const runs: number[] = [];
  if (cells.size === 0) return runs;
  const sorted = [...cells.keys()].sort((a, b) => a - b);
  let next = 0;
  for (const idx of sorted) {
    const value = cells.get(idx)!;
    if (idx > next) push(runs, idx - next, -1);
    push(runs, 1, value);
    next = idx + 1;
  }
  return runs;
}

function push(runs: number[], count: number, value: number): void {
  const n = runs.length;
  if (n >= 2 && runs[n - 1] === value) runs[n - 2]! += count;
  else runs.push(count, value);
}

/** Liest Lauflängen ab Zelle `at` zurück; `null`, wenn sie nicht stimmen (Form, Wertebereich, über 4096 Zellen). */
export function decodeWorldChunk(runs: unknown, at = 0): Map<number, number> | null {
  if (!Array.isArray(runs) || runs.length % 2 !== 0 || !int(at) || at < 0 || at >= WORLD_CHUNK_CELLS) return null;
  const cells = new Map<number, number>();
  let pos = at;
  for (let i = 0; i < runs.length; i += 2) {
    const count = runs[i];
    const value = runs[i + 1];
    if (!int(count) || count < 1 || !int(value) || value < -1 || value > 0xffff) return null;
    if (pos + count > WORLD_CHUNK_CELLS) return null;
    if (value !== -1) for (let k = 0; k < count; k += 1) cells.set(pos + k, value);
    pos += count;
  }
  return cells;
}

/** Block-Deltas `[cx, cy, cz, idx, block]` bzw. mit Zustand `[…, meta]` aus einem Abbild. */
export function worldChunkDeltas(coord: readonly [number, number, number], cells: ReadonlyMap<number, number>): number[][] {
  const out: number[][] = [];
  for (const [idx, value] of [...cells].sort((a, b) => a[0] - b[0])) {
    const block = value & 255;
    const meta = value >> 8;
    out.push(meta ? [coord[0], coord[1], coord[2], idx, block, meta] : [coord[0], coord[1], coord[2], idx, block]);
  }
  return out;
}

/**
 * Teilt ein Abbild in Stücke, deren Lauflängen als JSON höchstens `maxChars` Zeichen haben (ein voll umgebauter,
 * bunter Chunk passt nicht in eine Nachricht von 8 000 Zeichen). Jedes Stück trägt seine erste Zelle.
 */
export function splitWorldChunk(coord: [number, number, number], runs: WorldChunkRuns, maxChars = WORLD_CHUNK_BATCH_CHARS - 40): WorldChunkPiece[] {
  const pieces: WorldChunkPiece[] = [];
  let start = 0;
  let cell = 0;
  let current: number[] = [];
  let chars = 2;
  for (let i = 0; i < runs.length; i += 2) {
    const count = runs[i]!;
    const value = runs[i + 1]!;
    const add = String(count).length + String(value).length + 2;
    if (current.length > 0 && chars + add > maxChars) {
      pieces.push(start === 0 ? { c: coord, r: current } : { c: coord, r: current, a: start });
      current = [];
      chars = 2;
      start = cell;
    }
    // Eine führende Lücke braucht kein Stück: das Stück beginnt dann gleich hinter ihr.
    if (current.length === 0 && value === -1) {
      cell += count;
      start = cell;
      continue;
    }
    current.push(count, value);
    chars += add;
    cell += count;
  }
  if (current.length > 0) pieces.push(start === 0 ? { c: coord, r: current } : { c: coord, r: current, a: start });
  return pieces;
}

/** Packt Stücke in Listen, deren JSON höchstens `maxChars` Zeichen lang ist. */
export function packWorldChunkPieces(pieces: readonly WorldChunkPiece[], maxChars = WORLD_CHUNK_BATCH_CHARS): WorldChunkPiece[][] {
  const batches: WorldChunkPiece[][] = [];
  let current: WorldChunkPiece[] = [];
  let chars = 2;
  for (const piece of pieces) {
    const size = JSON.stringify(piece).length + 1;
    if (current.length > 0 && chars + size > maxChars) {
      batches.push(current);
      current = [];
      chars = 2;
    }
    current.push(piece);
    chars += size;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

/** Ein Stück aus dem Netz prüfen (Chunk im Wertebereich, Lauflängen gültig). */
export function worldChunkPieceCells(raw: unknown, maxChunk = 64, maxCy = 3): { coord: [number, number, number]; cells: Map<number, number> } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const c = p.c;
  if (!Array.isArray(c) || c.length !== 3 || !c.every(int)) return null;
  const [cx, cy, cz] = c as [number, number, number];
  if (Math.abs(cx) > maxChunk || Math.abs(cz) > maxChunk || cy < 0 || cy > maxCy) return null;
  if (p.a !== undefined && !int(p.a)) return null;
  const cells = decodeWorldChunk(p.r, p.a === undefined ? 0 : p.a);
  return cells ? { coord: [cx, cy, cz], cells } : null;
}

/**
 * Hält die geänderten Zellen eines Welt-Raums je Chunk. `apply` nimmt Deltas auf (neue Chunks über
 * `WORLD_CHUNKS_MAX` hinaus nicht), `takeWrites` liefert dem Adapter die seit dem letzten Mal geänderten
 * Abbilder (`null` = löschen).
 */
export class WorldChunkStore {
  private chunks = new Map<string, Map<number, number>>();
  private dirty = new Set<string>();
  private warnedNearlyFull = false;

  constructor(readonly maxChunks = WORLD_CHUNKS_MAX) {}

  get size(): number {
    return this.chunks.size;
  }

  /** Anzahl geänderter Zellen über alle Chunks. */
  cellCount(): number {
    let n = 0;
    for (const cells of this.chunks.values()) n += cells.size;
    return n;
  }

  keys(): string[] {
    return [...this.chunks.keys()];
  }

  /**
   * Nimmt Deltas `[cx, cy, cz, idx, block, meta?]` auf (Form vorher geprüft). Eine Änderung in einem neuen Chunk
   * entfällt, wenn schon `maxChunks` belegt sind (außer mit `force`, z. B. beim Übernehmen eines alten Stands).
   * Liefert einen Hinweis, wenn etwas entfiel oder 90 % zum ersten Mal erreicht sind.
   */
  apply(deltas: readonly (readonly number[])[], force = false): WorldChunkNotice | null {
    let refused = false;
    for (const d of deltas) {
      const key = worldChunkKey(d[0]!, d[1]!, d[2]!);
      let cells = this.chunks.get(key);
      if (!cells) {
        if (!force && this.chunks.size >= this.maxChunks) {
          refused = true;
          continue;
        }
        cells = new Map();
        this.chunks.set(key, cells);
      }
      cells.set(d[3]!, worldCellValue(d[4]!, d[5] ?? 0));
      this.dirty.add(key);
    }
    if (refused) return 'voll';
    if (!this.warnedNearlyFull && this.chunks.size >= Math.floor(this.maxChunks * 0.9)) {
      this.warnedNearlyFull = true;
      return 'fast-voll';
    }
    return null;
  }

  /** Alles vergessen (Neustart der Welt); die bisherigen Abbilder werden beim nächsten `takeWrites` gelöscht. */
  clear(): void {
    for (const key of this.chunks.keys()) this.dirty.add(key);
    this.chunks.clear();
    this.warnedNearlyFull = false;
  }

  /** Ein gespeichertes Abbild übernehmen (Lauflängen oder deren JSON); ersetzt den Chunk ganz. Ungültiges entfällt. */
  load(key: string, raw: unknown): boolean {
    const coord = parseWorldChunkKey(key);
    let runs = raw;
    if (typeof raw === 'string') {
      try {
        runs = JSON.parse(raw);
      } catch {
        return false;
      }
    }
    const cells = coord ? decodeWorldChunk(runs) : null;
    if (!cells) return false;
    if (cells.size === 0) this.chunks.delete(key);
    else this.chunks.set(key, cells);
    return true;
  }

  /** Abbilder als Zuordnung Schlüssel → Lauflängen (für den Schnappschuss ohne eigenen Speicher). */
  toRecord(): Record<string, WorldChunkRuns> {
    const out: Record<string, WorldChunkRuns> = {};
    for (const [key, cells] of this.chunks) out[key] = encodeWorldChunk(cells);
    return out;
  }

  /** Seit dem letzten Aufruf geänderte Abbilder als JSON-Text (`null`: Eintrag löschen). */
  takeWrites(): Map<string, string | null> {
    const out = new Map<string, string | null>();
    for (const key of this.dirty) {
      const cells = this.chunks.get(key);
      out.set(key, cells && cells.size > 0 ? JSON.stringify(encodeWorldChunk(cells)) : null);
    }
    this.dirty.clear();
    return out;
  }

  /** Alle geänderten Zellen als Deltas, die nächsten zuerst (höchstens `max`); für ältere Clients. */
  nearestDeltas(near: readonly [number, number] | null, max: number): number[][] {
    const out: number[][] = [];
    for (const key of this.byDistance([...this.chunks.keys()], near)) {
      const coord = parseWorldChunkKey(key)!;
      for (const d of worldChunkDeltas(coord, this.chunks.get(key)!)) {
        if (out.length >= max) return out;
        out.push(d);
      }
    }
    return out;
  }

  /**
   * Antwort auf eine Anfrage: die genannten Chunks mit Änderungen, die nächsten zuerst, als Listen von Stücken
   * (je Liste unter `WORLD_CHUNK_BATCH_CHARS`). Chunks ohne Änderung fehlen.
   */
  reply(keys: readonly string[], near: readonly [number, number] | null): WorldChunkPiece[][] {
    const pieces: WorldChunkPiece[] = [];
    for (const key of this.byDistance(keys.filter((k) => this.chunks.has(k)), near)) {
      pieces.push(...splitWorldChunk(parseWorldChunkKey(key)!, encodeWorldChunk(this.chunks.get(key)!)));
    }
    return packWorldChunkPieces(pieces);
  }

  private byDistance(keys: string[], near: readonly [number, number] | null): string[] {
    if (!near) return keys;
    const dist = (key: string) => {
      const [cx, , cz] = parseWorldChunkKey(key)!;
      return (cx * 16 + 8 - near[0]) ** 2 + (cz * 16 + 8 - near[1]) ** 2;
    };
    return [...keys].sort((a, b) => dist(a) - dist(b));
  }
}

/** Server-Antworten an genau eine Verbindung (Absender ist die eigene Kennung, wie beim Zurücksetzen #1764). */
export function worldChunkReplyPayload(list: WorldChunkPiece[]): string {
  return JSON.stringify({ k: 'e', s: 0, p: { type: 'chunk', list } });
}

export function worldChunkNoticePayload(notice: WorldChunkNotice): string {
  return JSON.stringify({ k: 'e', s: 0, p: { type: 'welt-voll', stufe: notice } });
}

/**
 * Art einer Chunk-Nachricht vom Client: `request` mit den gewünschten Schlüsseln, `server` für Arten, die nur
 * der Server schickt (werden verworfen), sonst `null` (keine Chunk-Nachricht).
 */
export function worldChunkMessage(payload: string): { kind: 'request'; keys: string[] } | { kind: 'server' } | null {
  if (!payload.includes('"chunk') && !payload.includes('"welt-voll"')) return null;
  let wire: unknown;
  try {
    wire = JSON.parse(payload);
  } catch {
    return null;
  }
  const p = (wire as { k?: unknown; p?: unknown } | null)?.p as { type?: unknown; c?: unknown } | undefined;
  if (!p || typeof p !== 'object' || (wire as { k?: unknown }).k !== 'e') return null;
  if (p.type === 'chunk' || p.type === 'welt-voll') return { kind: 'server' };
  if (p.type !== 'chunk?') return null;
  const list = p.c;
  if (!Array.isArray(list) || list.length === 0 || list.length > WORLD_CHUNK_REQUEST_MAX) return { kind: 'request', keys: [] };
  const keys = new Set<string>();
  for (const c of list) {
    if (Array.isArray(c) && c.length === 3 && c.every(int) && Math.abs(c[0]) <= 64 && c[1] >= 0 && c[1] <= 3 && Math.abs(c[2]) <= 64) {
      keys.add(worldChunkKey(c[0], c[1], c[2]));
    }
  }
  return { kind: 'request', keys: [...keys] };
}

/** Eimer für Anfragen je Verbindung; `false`, wenn die Anfrage zu früh kommt. */
export function worldChunkRequestTake(bucket: { tokens: number; at: number }, now: number): boolean {
  bucket.tokens = Math.min(WORLD_CHUNK_REQUESTS_BURST, bucket.tokens + ((now - bucket.at) / 1000) * WORLD_CHUNK_REQUESTS_PER_SECOND);
  bucket.at = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}
