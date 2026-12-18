import { parseKisten, withKiste, type KistenInhalt, type KisteSlots } from './kisten';
import {
  STREAMING_VOXEL_WORLD_BOUNDS,
  parseVoxelDeltas,
  type VoxelDeltaTuple,
} from '@brett-und-blatt/welt3d/light';

/*
 * Lokale Persistenz und Dokumentmodell für „Klötzchenland“ (#1611, W8 #1620).
 * Speichert ausschließlich Seed + kompakte Block-Deltas (`<= 24 000` Zeichen) im localStorage.
 */

export const KLOETZCHEN_STORAGE_KEY = 'brett-und-blatt:welt:kloetzchenland:v1';
export const DEFAULT_KLOETZCHEN_SEED = 'kloetzchenland-1';
export const MAX_KLOETZCHEN_DELTAS = 2048;
/** Ab so vielen Änderungen (90 %) zeigt die Oberfläche einen ruhigen Hinweis (WA-N). */
export const KLOETZCHEN_NEARLY_FULL_DELTAS = Math.floor(MAX_KLOETZCHEN_DELTAS * 0.9);
export const KLOETZCHEN_NEARLY_FULL_NOTICE = 'Diese Welt ist fast voll. Ältere Änderungen werden zusammengefasst.';
export function kloetzchenNearlyFull(deltaCount: number): boolean {
  return deltaCount >= KLOETZCHEN_NEARLY_FULL_DELTAS;
}
export const MAX_KLOETZCHEN_CHARS = 24_000;

export interface KloetzchenDocument {
  /** 1 = Blöcke; 2 = zusätzlich `kisten` (3.C, #1843). Ein Dokument ohne gefüllte Kisten wird weiter als 1 gespeichert. */
  v: 1 | 2;
  rev: number;
  seed: string;
  allowGuestsBuild: boolean;
  deltas: VoxelDeltaTuple[];
  /** Inhalt der gefüllten Kisten, Schlüssel „x,y,z“ der Blockzelle; fehlt, solange keine Kiste Inhalt hat. */
  kisten?: KistenInhalt;
}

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
}

export function createStarterKloetzchenDoc(seed = DEFAULT_KLOETZCHEN_SEED, allowGuestsBuild = true): KloetzchenDocument {
  return {
    v: 1,
    rev: 1,
    seed: seed.trim() || DEFAULT_KLOETZCHEN_SEED,
    allowGuestsBuild,
    deltas: [],
  };
}

export function cloneKloetzchenDoc(doc: KloetzchenDocument): KloetzchenDocument {
  return {
    ...kistenFields(doc.kisten ? structuredClone(doc.kisten) : undefined),
    rev: doc.rev,
    seed: doc.seed,
    allowGuestsBuild: doc.allowGuestsBuild,
    deltas: doc.deltas.map((d) => (d[5] ? ([d[0], d[1], d[2], d[3], d[4], d[5]] as const) : ([d[0], d[1], d[2], d[3], d[4]] as const))),
  };
}

export function appendDeltaToDoc(
  doc: KloetzchenDocument,
  delta: VoxelDeltaTuple,
): KloetzchenDocument {
  const key = `${delta[0]},${delta[1]},${delta[2]}:${delta[3]}`;
  const filtered = doc.deltas.filter((d) => `${d[0]},${d[1]},${d[2]}:${d[3]}` !== key);
  filtered.push(delta[5] ? [delta[0], delta[1], delta[2], delta[3], delta[4], delta[5]] : [delta[0], delta[1], delta[2], delta[3], delta[4]]);
  if (filtered.length > MAX_KLOETZCHEN_DELTAS) {
    filtered.splice(0, filtered.length - MAX_KLOETZCHEN_DELTAS);
  }
  return {
    ...kistenFields(doc.kisten),
    rev: doc.rev + 1,
    seed: doc.seed,
    allowGuestsBuild: doc.allowGuestsBuild,
    deltas: filtered,
  };
}

export function serializeKloetzchenDoc(doc: KloetzchenDocument): string {
  const deltas = doc.deltas.slice(-MAX_KLOETZCHEN_DELTAS);
  const head = { ...kistenFields(doc.kisten), rev: doc.rev, seed: doc.seed, allowGuestsBuild: doc.allowGuestsBuild };
  // Kisten gehen vor und sparen nichts an den Blöcken ein: ihr Platz kommt zur Grenze hinzu (nichts geht verloren).
  const limit = MAX_KLOETZCHEN_CHARS + (head.kisten ? JSON.stringify(head.kisten).length : 0);
  while (deltas.length > 0) {
    const payload = JSON.stringify({ ...head, deltas });
    if (payload.length <= limit) return payload;
    deltas.splice(0, Math.max(1, Math.floor(deltas.length * 0.25)));
  }
  return JSON.stringify({ ...head, deltas: [] });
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
    const deltas = parseVoxelDeltas(
      JSON.stringify(parsed.deltas ?? []),
      STREAMING_VOXEL_WORLD_BOUNDS,
      MAX_KLOETZCHEN_DELTAS,
    );
    // Version 1 kennt keine Kisten; ein v1-Dokument lädt wie bisher, ein v2-Dokument bringt seine Kisten mit.
    const kisten = parseKisten(parsed.kisten);
    return {
      ...kistenFields(kisten),
      rev,
      seed,
      allowGuestsBuild,
      deltas,
    };
  } catch {
    return fallback();
  }
}

export function loadStoredKloetzchenDoc(profile?: KloetzchenStoreProfile): KloetzchenDocument {
  const fresh = (): KloetzchenDocument => createStarterKloetzchenDoc(profile?.seed, profile?.allowGuestsBuild);
  if (typeof window === 'undefined') return fresh();
  try {
    return parseKloetzchenDoc(window.localStorage.getItem(profile?.storageKey ?? KLOETZCHEN_STORAGE_KEY), profile);
  } catch {
    return fresh();
  }
}

export function saveStoredKloetzchenDoc(doc: KloetzchenDocument, profile?: Pick<KloetzchenStoreProfile, 'storageKey'>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(profile?.storageKey ?? KLOETZCHEN_STORAGE_KEY, serializeKloetzchenDoc(doc));
  } catch {
    // Speicherlimit oder privater Modus
  }
}
