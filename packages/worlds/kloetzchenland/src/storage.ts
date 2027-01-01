import { hasOfenContent, parseOefen, parseWerkbaenke, type Oefen, type OfenStand, type Werkbaenke, type WorldMode } from '@brett-und-blatt/online';
import { parseKisten, withKiste, type KistenInhalt, type KisteSlots } from './kisten';
import { parseTameState, tiereField, type TameState } from './zaehmen';
import {
  isValidVoxelDelta,
  isVoxelGeneratorVersion,
  parseVoxelDeltas,
  voxelBoundsFor,
  type VoxelDeltaTuple,
  type VoxelGeneratorVersion,
  type VoxelWorldBounds,
} from '@brett-und-blatt/welt3d/light';
import { WORLD_CHUNKS_MAX, decodeWorldChunk, encodeWorldChunk, parseWorldChunkKey, worldCellValue, worldChunkDeltas, worldChunkKey } from '@brett-und-blatt/online';

/*
 * Lokale Persistenz und Dokumentmodell für „Klötzchenland“ (#1611, W8 #1620).
 * Speichert Seed + kompakte Block-Deltas im localStorage: die jüngsten als Liste (`<= 24 000` Zeichen, höchstens 2048),
 * ältere seit WA-I1 (#1844) zusammengefasst als Chunk-Abbilder (`chunks`, gleiche Kodierung wie der Raum-Speicher).
 * Im Speicher des Geräts hält das Dokument alle Änderungen; nichts wird mehr still verworfen.
 */

export const KLOETZCHEN_STORAGE_KEY = 'brett-und-blatt:welt:kloetzchenland:v1';
export const DEFAULT_KLOETZCHEN_SEED = 'kloetzchenland-1';
/** So viele jüngste Änderungen stehen als Liste im Speicher und höchstens in einem Schnappschuss; ältere als Chunk-Abbild. */
export const MAX_KLOETZCHEN_DELTAS = 2048;
/** Richtwert für geänderte Chunks einer Welt (wie im Raum, `WORLD_CHUNKS_MAX`). */
export const KLOETZCHEN_MAX_CHUNKS = WORLD_CHUNKS_MAX;
/** Ab so vielen geänderten Chunks (90 %) zeigt die Oberfläche einen ruhigen Hinweis (WA-N, angepasst in WA-I1). */
export const KLOETZCHEN_NEARLY_FULL_CHUNKS = Math.floor(KLOETZCHEN_MAX_CHUNKS * 0.9);
export const KLOETZCHEN_NEARLY_FULL_NOTICE = 'Diese Welt ist fast voll. Baue am besten dort weiter, wo du schon gebaut hast.';
/** Der Raum hält keine neuen Gegenden mehr (Hinweis des Servers `welt-voll`, Stufe `voll`). */
export const KLOETZCHEN_FULL_NOTICE = 'Diese Welt ist voll. Neue Bauten in weiteren Gegenden bleiben am Tisch nicht erhalten.';
/** Der Speicher dieses Geräts nimmt die Welt nicht mehr ganz auf. */
export const KLOETZCHEN_STORAGE_FULL_NOTICE = 'Diese Welt passt nicht mehr ganz in den Speicher dieses Geräts.';

/** Anzahl geänderter Chunks eines Dokuments. */
export function kloetzchenChunkCount(doc: Pick<KloetzchenDocument, 'deltas'>): number {
  const seen = new Set<number>();
  for (const d of doc.deltas) seen.add(((d[0] + 128) * 16 + d[1]) * 256 + (d[2] + 128));
  return seen.size;
}

export function kloetzchenNearlyFull(doc: Pick<KloetzchenDocument, 'deltas'>): boolean {
  return kloetzchenChunkCount(doc) >= KLOETZCHEN_NEARLY_FULL_CHUNKS;
}
export const MAX_KLOETZCHEN_CHARS = 24_000;

export interface KloetzchenDocument {
  /** 1 = Blöcke; 2 = zusätzlich `kisten` (3.C, #1843). Ein Dokument ohne gefüllte Kisten wird weiter als 1 gespeichert. */
  v: 1 | 2;
  rev: number;
  seed: string;
  allowGuestsBuild: boolean;
  /**
   * Bauwerkzeuge (3.E, #1845): Gäste dürfen auch großbauen (Stufe „großbauen“); fehlt = nur „bauen“. Gilt nur im Raum,
   * wird nicht lokal gespeichert.
   */
  guestTools?: true;
  deltas: VoxelDeltaTuple[];
  /** Inhalt der gefüllten Kisten, Schlüssel „x,y,z“ der Blockzelle; fehlt, solange keine Kiste Inhalt hat. */
  kisten?: KistenInhalt;
  /**
   * Öfen und Werkbankstufen (#1802), Schlüssel „x,y,z“; fehlen ohne Einträge. Keine neue Version: Ältere Dokumente laden
   * unverändert. Im Raum führt der Server den Stand.
   */
  oefen?: Oefen;
  werkbaenke?: Werkbaenke;
  /**
   * Gezähmte Tiere (3.G, #1846): Besitzer, Folgen/Bleiben, Name aus der festen Liste, Platz. Fehlt ohne gezähmte Tiere;
   * ein älterer Stand liest das Dokument ohne dieses Feld weiter (keine neue Version nötig).
   */
  tiere?: TameState;
  /**
   * Generator-Version (3.F, #1847): 2 = Landschaften mit Biomen und Fundorten, 3 = dazu tiefe Höhlen (#2230). Fehlt = 1 (alle älteren Welten); eine
   * Welt behält ihre Version für immer, damit gespeicherte Änderungen auf dem Gelände bleiben, auf dem sie gebaut wurden.
   */
  gen?: 2 | 3;
  /** Spielmodus (#2230): nur „ueberleben“ steht im Dokument; fehlt = friedlich (alle älteren Welten). Im Raum gilt der Stand des Servers. */
  modus?: 'ueberleben';
}

/** Felder `oefen` und `werkbaenke` übernehmen (fehlen, wenn leer, damit alte Dokumente zeichengleich bleiben). */
export function ofenFields(doc: { oefen?: Oefen; werkbaenke?: Werkbaenke }): { oefen?: Oefen; werkbaenke?: Werkbaenke } {
  return {
    ...(doc.oefen && Object.keys(doc.oefen).length > 0 ? { oefen: doc.oefen } : {}),
    ...(doc.werkbaenke && Object.keys(doc.werkbaenke).length > 0 ? { werkbaenke: doc.werkbaenke } : {}),
  };
}

export const ofenStandOfDoc = (doc: Pick<KloetzchenDocument, 'oefen' | 'werkbaenke'>): OfenStand => ({ oefen: doc.oefen ?? {}, werkbaenke: doc.werkbaenke ?? {} });

/** Dokument mit diesem Stand der Öfen und Werkbänke (`rev` +1). */
export function withOfenInDoc(doc: KloetzchenDocument, stand: OfenStand): KloetzchenDocument {
  const { oefen: _o, werkbaenke: _w, ...rest } = doc;
  void _o;
  void _w;
  return { ...rest, rev: doc.rev + 1, ...ofenFields(stand) };
}

/** Spielmodus eines Dokuments (fehlt oder unbekannt = friedlich). */
export const modeOfDoc = (doc: Pick<KloetzchenDocument, 'modus'>): WorldMode => (doc.modus === 'ueberleben' ? 'ueberleben' : 'friedlich');
/** Feld `modus` übernehmen (fehlt bei friedlich, damit alte Dokumente zeichengleich bleiben). */
export const modusField = (doc: Pick<KloetzchenDocument, 'modus'>): { modus?: 'ueberleben' } => (doc.modus === 'ueberleben' ? { modus: 'ueberleben' } : {});
/** Dokument mit anderem Modus; Blöcke, Kisten und Tiere bleiben unberührt. Unverändert dasselbe Objekt. */
export function withModeInDoc(doc: KloetzchenDocument, mode: WorldMode): KloetzchenDocument {
  if (modeOfDoc(doc) === mode) return doc;
  const { modus: _old, ...rest } = doc;
  void _old;
  return { ...rest, rev: doc.rev + 1, ...(mode === 'ueberleben' ? { modus: 'ueberleben' as const } : {}) };
}

/** Generator-Version eines Dokuments (fehlt = 1). */
export const genOfDoc = (doc: Pick<KloetzchenDocument, 'gen'>): VoxelGeneratorVersion => (isVoxelGeneratorVersion(doc.gen) ? doc.gen : 1);
/** Feld `gen` übernehmen (fehlt bei Version 1, damit alte Dokumente zeichengleich bleiben). */
export const genField = (doc: { gen?: unknown }): { gen?: 2 | 3 } => (doc.gen === 2 || doc.gen === 3 ? { gen: doc.gen } : {});

/** Dokument mit diesem Kisteninhalt (`rev` +1); leere Kisten fallen aus der Liste, ohne Kisten bleibt es ein v1-Dokument. */
export function withKisteInDoc(doc: KloetzchenDocument, key: string, slots: KisteSlots): KloetzchenDocument {
  const kisten = withKiste(doc.kisten, key, slots);
  const { kisten: _old, ...rest } = doc;
  void _old;
  return Object.keys(kisten).length > 0 ? { ...rest, v: 2, rev: doc.rev + 1, kisten } : { ...rest, v: 1, rev: doc.rev + 1 };
}

/** Kisten mit anderem Inhalt übernehmen (Schnappschuss aus dem Raum); Dokument sonst unverändert. */
function kistenFields(kisten: KistenInhalt | undefined): { v: 1 | 2; kisten?: KistenInhalt } {
  return kisten && Object.keys(kisten).length > 0 ? { v: 2, kisten } : { v: 1 };
}


/** Angaben einer Ausprägung (Klötzchenland, Dorf …) für frische und gespeicherte Stände. */
export interface KloetzchenStoreProfile {
  storageKey: string;
  seed: string;
  allowGuestsBuild: boolean;
  /** Übungswelt: immer frisch, nichts wird gespeichert. */
  ephemeral?: boolean;
}

export function createStarterKloetzchenDoc(seed = DEFAULT_KLOETZCHEN_SEED, allowGuestsBuild = true, gen: VoxelGeneratorVersion = 1): KloetzchenDocument {
  return {
    v: 1,
    rev: 1,
    seed: seed.trim() || DEFAULT_KLOETZCHEN_SEED,
    allowGuestsBuild,
    ...genField({ gen }),
    deltas: [],
  };
}

export function cloneKloetzchenDoc(doc: KloetzchenDocument): KloetzchenDocument {
  return {
    ...kistenFields(doc.kisten ? structuredClone(doc.kisten) : undefined),
    ...ofenFields(structuredClone({ oefen: doc.oefen, werkbaenke: doc.werkbaenke })),
    rev: doc.rev,
    seed: doc.seed,
    allowGuestsBuild: doc.allowGuestsBuild,
    ...guestToolsField(doc),
    ...tiereField(doc.tiere ? structuredClone(doc.tiere) : undefined),
    ...genField(doc),
    ...modusField(doc),
    deltas: doc.deltas.map((d) => (d[5] ? ([d[0], d[1], d[2], d[3], d[4], d[5]] as const) : ([d[0], d[1], d[2], d[3], d[4]] as const))),
  };
}

/** Recht „großbauen“ der Gäste übernehmen (fehlt, wenn aus). */
export const guestToolsField = (doc: Pick<KloetzchenDocument, 'guestTools'>): { guestTools?: true } => (doc.guestTools ? { guestTools: true } : {});

const copyDelta = (d: VoxelDeltaTuple): VoxelDeltaTuple => (d[5] ? [d[0], d[1], d[2], d[3], d[4], d[5]] : [d[0], d[1], d[2], d[3], d[4]]);
const cellKey = (d: VoxelDeltaTuple): string => `${d[0]},${d[1]},${d[2]}:${d[3]}`;

/** Eine Änderung anhängen; eine ältere an derselben Zelle entfällt. Ohne Obergrenze (WA-I1): nichts geht verloren. */
export function appendDeltaToDoc(
  doc: KloetzchenDocument,
  delta: VoxelDeltaTuple,
): KloetzchenDocument {
  const [cx, cy, cz, idx] = delta;
  const filtered = doc.deltas.filter((d) => d[3] !== idx || d[0] !== cx || d[1] !== cy || d[2] !== cz);
  filtered.push(copyDelta(delta));
  return {
    ...kistenFields(doc.kisten),
    ...ofenFields(doc),
    rev: doc.rev + 1,
    seed: doc.seed,
    allowGuestsBuild: doc.allowGuestsBuild,
    ...guestToolsField(doc),
    ...tiereField(doc.tiere),
    ...genField(doc),
    ...modusField(doc),
    deltas: filtered,
  };
}

/** Viele Änderungen auf einmal anhängen (Stapel, Chunks aus dem Raum): in einem Durchgang statt je Änderung. */
export function appendDeltasToDoc(doc: KloetzchenDocument, deltas: readonly VoxelDeltaTuple[]): KloetzchenDocument {
  if (deltas.length === 0) return doc;
  if (deltas.length === 1) return appendDeltaToDoc(doc, deltas[0]!);
  return { ...kistenFields(doc.kisten), ...ofenFields(doc), rev: doc.rev + 1, seed: doc.seed, allowGuestsBuild: doc.allowGuestsBuild, ...guestToolsField(doc), ...tiereField(doc.tiere), ...genField(doc), ...modusField(doc), deltas: mergeDeltaLists(doc.deltas, deltas) };
}

/** Ältere und neuere Änderungen zusammenführen; je Zelle gilt die neuere, die Reihenfolge bleibt „älteste zuerst“. */
function mergeDeltaLists(older: readonly VoxelDeltaTuple[], newer: readonly VoxelDeltaTuple[]): VoxelDeltaTuple[] {
  const map = new Map<string, VoxelDeltaTuple>();
  for (const d of older) map.set(cellKey(d), d);
  for (const d of newer) {
    const key = cellKey(d);
    map.delete(key);
    map.set(key, copyDelta(d));
  }
  return [...map.values()];
}

/** Ältere Änderungen zu Chunk-Abbildern zusammenfassen (Schlüssel „cx,cy,cz“ → Lauflängen). */
function foldIntoChunks(deltas: readonly VoxelDeltaTuple[]): Record<string, number[]> {
  const chunks = new Map<string, Map<number, number>>();
  for (const d of deltas) {
    const key = worldChunkKey(d[0], d[1], d[2]);
    let cells = chunks.get(key);
    if (!cells) chunks.set(key, (cells = new Map()));
    cells.set(d[3], worldCellValue(d[4], d[5] ?? 0));
  }
  const out: Record<string, number[]> = {};
  for (const [key, cells] of chunks) out[key] = encodeWorldChunk(cells);
  return out;
}

/** Chunk-Abbilder aus dem Speicher wieder als Änderungen; Ungültiges entfällt. */
function unfoldChunks(raw: unknown, bounds: VoxelWorldBounds): VoxelDeltaTuple[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const out: VoxelDeltaTuple[] = [];
  for (const [key, runs] of Object.entries(raw as Record<string, unknown>)) {
    const coord = parseWorldChunkKey(key);
    const cells = coord ? decodeWorldChunk(runs) : null;
    if (!coord || !cells) continue;
    for (const d of worldChunkDeltas(coord, cells)) if (isValidVoxelDelta(d, bounds)) out.push(d);
  }
  return out;
}

/**
 * Text für den Speicher: die jüngsten Änderungen als Liste (höchstens 2048 und `MAX_KLOETZCHEN_CHARS`), alle älteren
 * zusammengefasst als Chunk-Abbilder (`chunks`, dann `v: 3`). Früher fielen die ältesten hier still weg.
 */
export function serializeKloetzchenDoc(doc: KloetzchenDocument): string {
  const head = { ...kistenFields(doc.kisten), ...ofenFields(doc), rev: doc.rev, seed: doc.seed, allowGuestsBuild: doc.allowGuestsBuild, ...tiereField(doc.tiere), ...genField(doc), ...modusField(doc) };
  // Kisten und Tiere gehen vor und sparen nichts an den Blöcken ein: ihr Platz kommt zur Grenze hinzu (nichts geht verloren).
  const limit = MAX_KLOETZCHEN_CHARS + (head.kisten ? JSON.stringify(head.kisten).length : 0) + (head.tiere ? JSON.stringify(head.tiere).length : 0) + JSON.stringify([head.oefen ?? null, head.werkbaenke ?? null]).length;
  let start = Math.max(0, doc.deltas.length - MAX_KLOETZCHEN_DELTAS);
  while (start < doc.deltas.length && JSON.stringify({ ...head, deltas: doc.deltas.slice(start) }).length > limit) {
    start += Math.max(1, Math.floor((doc.deltas.length - start) * 0.25));
  }
  const recent = doc.deltas.slice(start);
  if (start === 0) return JSON.stringify({ ...head, deltas: recent });
  return JSON.stringify({ ...head, v: 3, chunks: foldIntoChunks(doc.deltas.slice(0, start)), deltas: recent });
}

export function parseKloetzchenDoc(raw: string | null | undefined, profile?: Pick<KloetzchenStoreProfile, 'seed' | 'allowGuestsBuild'>): KloetzchenDocument {
  const fallback = (): KloetzchenDocument => createStarterKloetzchenDoc(profile?.seed, profile?.allowGuestsBuild);
  if (!raw || typeof raw !== 'string') return fallback();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback();
    }
    const seed =
      typeof parsed.seed === 'string' && parsed.seed.trim().length > 0 && parsed.seed.length <= 48
        ? parsed.seed.trim()
        : (profile?.seed ?? DEFAULT_KLOETZCHEN_SEED);
    const rev = typeof parsed.rev === 'number' && Number.isFinite(parsed.rev) && parsed.rev >= 1
      ? Math.trunc(parsed.rev)
      : 1;
    const allowGuestsBuild = typeof parsed.allowGuestsBuild === 'boolean' ? parsed.allowGuestsBuild : (profile?.allowGuestsBuild ?? true);
    const bounds = voxelBoundsFor(genOfDoc(genField(parsed)), true);
    const recent = parseVoxelDeltas(
      JSON.stringify(parsed.deltas ?? []),
      bounds,
      MAX_KLOETZCHEN_DELTAS,
    );
    // v3 (WA-I1): ältere Änderungen als Chunk-Abbilder vor die jüngsten; v1/v2 haben keine und laden wie bisher.
    const older = unfoldChunks(parsed.chunks, bounds);
    const deltas = older.length > 0 ? mergeDeltaLists(older, recent) : recent;
    // Version 1 kennt keine Kisten; ein v1-Dokument lädt wie bisher, ein v2-Dokument bringt seine Kisten mit.
    const kisten = parseKisten(parsed.kisten);
    // Öfen und Werkbankstufen (#1802): fehlen in älteren Dokumenten; Zeitpunkte werden an der Uhr des Geräts begrenzt.
    const oefen = ofenFields({ oefen: parseOefen(parsed.oefen, Date.now()), werkbaenke: parseWerkbaenke(parsed.werkbaenke) });
    // Gezähmte Tiere (3.G): fehlen in älteren Dokumenten; Ungültiges fällt still heraus, die Blöcke laden trotzdem.
    const tiere = parseTameState(parsed.tiere);
    // Generator-Version (3.F): nur 2 und 3 werden übernommen, alles andere (fehlt, unbekannt) bleibt Version 1.
    return {
      ...kistenFields(kisten),
      ...oefen,
      rev,
      seed,
      allowGuestsBuild,
      ...tiereField(tiere),
      ...genField(parsed),
      ...(parsed.modus === 'ueberleben' ? { modus: 'ueberleben' as const } : {}),
      deltas,
    };
  } catch {
    return fallback();
  }
}

/**
 * Tiefe Welten (Version 3, #2230) liegen unter einem eigenen Schlüssel: Ein älterer Stand der App liest dort nicht und kann sie
 * deshalb nicht als flache Welt öffnen und überschreiben.
 */
export const deepStorageKey = (storageKey: string): string => `${storageKey}:tief`;

/**
 * Welten mit Öfen oder ausgebauter Werkbank (#1802) liegen ebenfalls unter einem eigenen Schlüssel: Ein älterer Stand der
 * App, etwa in einem lange offenen zweiten Tab, liest und schreibt dort nicht und kann die Öfen nicht wegwerfen. Einmal
 * angelegt, bleibt dieser Schlüssel maßgeblich.
 */
export const ofenStorageKey = (storageKey: string): string => `${storageKey}:ofen`;

const readStoredText = (key: string): string | null =>
  window.localStorage.getItem(ofenStorageKey(key)) ?? window.localStorage.getItem(deepStorageKey(key)) ?? window.localStorage.getItem(key);

/** Lädt den gespeicherten Stand; ohne Stand eine frische Welt (mit `freshGen` 2: Landschaften, 3.F; 3: tiefe Höhlen). */
export function loadStoredKloetzchenDoc(profile?: KloetzchenStoreProfile, freshGen: VoxelGeneratorVersion = 1): KloetzchenDocument {
  const fresh = (): KloetzchenDocument => createStarterKloetzchenDoc(profile?.seed, profile?.allowGuestsBuild, freshGen);
  if (typeof window === 'undefined' || profile?.ephemeral) return fresh();
  try {
    const key = profile?.storageKey ?? KLOETZCHEN_STORAGE_KEY;
    const raw = readStoredText(key);
    if (raw === null) return fresh();
    return parseKloetzchenDoc(raw, profile);
  } catch {
    return fresh();
  }
}

/** Generator-Version der gespeicherten Welt; `null`, wenn auf diesem Gerät keine liegt. */
export function storedKloetzchenGen(profile?: Pick<KloetzchenStoreProfile, 'storageKey'>): VoxelGeneratorVersion | null {
  if (typeof window === 'undefined') return null;
  try {
    const key = profile?.storageKey ?? KLOETZCHEN_STORAGE_KEY;
    const raw = readStoredText(key);
    return raw === null ? null : genOfDoc(parseKloetzchenDoc(raw));
  } catch {
    return null;
  }
}

/** Merkzettel: aus der gespeicherten Welt wurde dieser Raum geöffnet (nur auf dem Gerät), damit sie nach dem Neuladen weitergeht. */
export const roomOfWorldKey = (storageKey: string): string => `${storageKey}:raum`;

export function rememberRoomOfWorld(profile: Pick<KloetzchenStoreProfile, 'storageKey'>, code: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (code) window.localStorage.setItem(roomOfWorldKey(profile.storageKey), code);
    else window.localStorage.removeItem(roomOfWorldKey(profile.storageKey));
  } catch {
    /* ohne Speicher kein Merkzettel */
  }
}

export function isRoomOfWorld(profile: Pick<KloetzchenStoreProfile, 'storageKey'>, code: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(roomOfWorldKey(profile.storageKey)) === code;
  } catch {
    return false;
  }
}

/** Speichert das Dokument; `false`, wenn der Speicher des Geräts es nicht aufnimmt (voll oder privater Modus). */
export function saveStoredKloetzchenDoc(doc: KloetzchenDocument, profile?: Pick<KloetzchenStoreProfile, 'storageKey' | 'ephemeral'>): boolean {
  if (typeof window === 'undefined' || profile?.ephemeral) return true;
  try {
    const key = profile?.storageKey ?? KLOETZCHEN_STORAGE_KEY;
    const text = serializeKloetzchenDoc(doc);
    if (window.localStorage.getItem(ofenStorageKey(key)) !== null || hasOfenContent(JSON.parse(text) as Parameters<typeof hasOfenContent>[0])) {
      // Die Schlüssel der älteren Fassungen bleiben, wie sie sind.
      window.localStorage.setItem(ofenStorageKey(key), text);
      return true;
    }
    window.localStorage.setItem(doc.gen === 3 ? deepStorageKey(key) : key, text);
    // Geladen wird die tiefe Welt vor der flachen. Eine flache daneben bleibt liegen (nichts wird gelöscht, ein älterer Stand der App
    // zeigt sie weiter); nur wer eine flache Welt speichert, ersetzt damit die tiefe.
    if (doc.gen !== 3) window.localStorage.removeItem(deepStorageKey(key));
    return true;
  } catch {
    // Speicherlimit oder privater Modus: der alte Stand bleibt, die Oberfläche zeigt einen Hinweis.
    return false;
  }
}
