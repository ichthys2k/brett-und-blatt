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
  v: 1;
  rev: number;
  seed: string;
  allowGuestsBuild: boolean;
  deltas: VoxelDeltaTuple[];
}

export function createStarterKloetzchenDoc(seed = DEFAULT_KLOETZCHEN_SEED): KloetzchenDocument {
  return {
    v: 1,
    rev: 1,
    seed: seed.trim() || DEFAULT_KLOETZCHEN_SEED,
    allowGuestsBuild: true,
    deltas: [],
  };
}

export function cloneKloetzchenDoc(doc: KloetzchenDocument): KloetzchenDocument {
  return {
    v: 1,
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
    v: 1,
    rev: doc.rev + 1,
    seed: doc.seed,
    allowGuestsBuild: doc.allowGuestsBuild,
    deltas: filtered,
  };
}

export function serializeKloetzchenDoc(doc: KloetzchenDocument): string {
  const deltas = doc.deltas.slice(-MAX_KLOETZCHEN_DELTAS);
  while (deltas.length > 0) {
    const payload = JSON.stringify({
      v: 1,
      rev: doc.rev,
      seed: doc.seed,
      allowGuestsBuild: doc.allowGuestsBuild,
      deltas,
    });
    if (payload.length <= MAX_KLOETZCHEN_CHARS) return payload;
    deltas.splice(0, Math.max(1, Math.floor(deltas.length * 0.25)));
  }
  return JSON.stringify({
    v: 1,
    rev: doc.rev,
    seed: doc.seed,
    allowGuestsBuild: doc.allowGuestsBuild,
    deltas: [],
  });
}

export function parseKloetzchenDoc(raw: string | null | undefined): KloetzchenDocument {
  if (!raw || typeof raw !== 'string') return createStarterKloetzchenDoc();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createStarterKloetzchenDoc();
    }
    const seed =
      typeof parsed.seed === 'string' && parsed.seed.trim().length > 0 && parsed.seed.length <= 48
        ? parsed.seed.trim()
        : DEFAULT_KLOETZCHEN_SEED;
    const rev = typeof parsed.rev === 'number' && Number.isFinite(parsed.rev) && parsed.rev >= 1
      ? Math.trunc(parsed.rev)
      : 1;
    const allowGuestsBuild = typeof parsed.allowGuestsBuild === 'boolean' ? parsed.allowGuestsBuild : true;
    const deltas = parseVoxelDeltas(
      JSON.stringify(parsed.deltas ?? []),
      STREAMING_VOXEL_WORLD_BOUNDS,
      MAX_KLOETZCHEN_DELTAS,
    );
    return {
      v: 1,
      rev,
      seed,
      allowGuestsBuild,
      deltas,
    };
  } catch {
    return createStarterKloetzchenDoc();
  }
}

export function loadStoredKloetzchenDoc(): KloetzchenDocument {
  if (typeof window === 'undefined') return createStarterKloetzchenDoc();
  try {
    return parseKloetzchenDoc(window.localStorage.getItem(KLOETZCHEN_STORAGE_KEY));
  } catch {
    return createStarterKloetzchenDoc();
  }
}

export function saveStoredKloetzchenDoc(doc: KloetzchenDocument): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KLOETZCHEN_STORAGE_KEY, serializeKloetzchenDoc(doc));
  } catch {
    // Speicherlimit oder privater Modus
  }
}
