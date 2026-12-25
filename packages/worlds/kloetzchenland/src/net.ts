import { isValidMobHandover, isValidMobHit, isValidMobList, type MobNetEvent } from './mobs';
import {
  CHUNK_SIZE,
  STREAMING_VOXEL_WORLD_BOUNDS,
  VOXEL_MIN_Y,
  indexToLocal,
  isValidVoxelDelta,
  voxelBoundsFor,
  type GrabWire,
  type Vec3,
  type VoxelDeltaTuple,
  type WorldBounds,
  type WorldNetChannelMode,
  BLOCK_BRENNOFEN,
} from '@brett-und-blatt/welt3d/light';
import { GRAB_EVENT_TYPE, grabEventValid, isPhraseId, isSocialType, socialEventValid } from '@brett-und-blatt/online';
import { isValidHandEvent, type HandNetEvent } from './haendeNetz';
import type { SocialEvent } from './zusammen';
import { isEmoteId } from './emotes';
import { isValidKisteEvent, type KisteDiagnostics, type KisteNetEvent } from './kiste';
import { isValidSharedState, type SharedState } from '@brett-und-blatt/hud/light';
import { KISTE_ID, KLOETZCHEN_HUD } from './hud';
import { isValidKisten, parseKisten, type KistenInhalt } from './kisten';
import { isDayPhase } from './tageszeit';
import { isWetterUhr } from './wetter';
import { isValidTameState, isValidTierEvent, isValidTierlageEvent, parseTameState, tiereField, type TameState, type TierNetEvent } from './zaehmen';
import {
  DEFAULT_KLOETZCHEN_SEED,
  MAX_KLOETZCHEN_DELTAS,
  appendDeltaToDoc,
  appendDeltasToDoc,
  createStarterKloetzchenDoc,
  genField,
  genOfDoc,
  modusField,
  ofenFields,
  type KloetzchenDocument,
} from './storage';

/** `reset`-Ereignis für ein frisches Dokument; ab Version 2 trägt es `gen` und das Blockformat (ältere Stände laden neu). */
export function resetEventOf(doc: Pick<KloetzchenDocument, 'seed' | 'gen'>, by: string): Extract<KloetzchenNetEvent, { type: 'reset' }> {
  return doc.gen === 2 || doc.gen === 3 ? { type: 'reset', seed: doc.seed, by, gen: doc.gen, v: blockFormatOf(doc) } : { type: 'reset', seed: doc.seed, by };
}

/*
 * Reines Multiplayer-, Plausibilitäts-, Anti-Griefing- & Delta-Snapshot-Modell für „Klötzchenland“ (#1620).
 * Strikt frei von `three`, React und DOM.
 */

/** Größte erlaubte Welt (Chunk-Streaming, #1639); die kleine Welt ist darin enthalten. */
const DEEP_BOUNDS = voxelBoundsFor(3, true);
const WORLD_MIN_X = STREAMING_VOXEL_WORLD_BOUNDS.minCx * CHUNK_SIZE;
const WORLD_MAX_X = (STREAMING_VOXEL_WORLD_BOUNDS.maxCx + 1) * CHUNK_SIZE;
const WORLD_MIN_Z = STREAMING_VOXEL_WORLD_BOUNDS.minCz * CHUNK_SIZE;
const WORLD_MAX_Z = (STREAMING_VOXEL_WORLD_BOUNDS.maxCz + 1) * CHUNK_SIZE;

export const KLOETZCHEN_WORLD_BOUNDS: WorldBounds = {
  minX: WORLD_MIN_X,
  maxX: WORLD_MAX_X,
  minY: VOXEL_MIN_Y,
  // So hoch wie die höchste Welt (Version 3); über Block-Änderungen entscheidet die Version der Welt.
  maxY: (DEEP_BOUNDS.maxCy + 1) * CHUNK_SIZE,
  minZ: WORLD_MIN_Z,
  maxZ: WORLD_MAX_Z,
};

/**
 * Version des Blockformats im Netz (WA-N). 1 = Kennungen bis 255, Deltas mit 5 oder 6 Zahlen, Ereignis `bau`.
 * 2 = Blockformen (#1843): Kennungen 42–53 mit Zustand im 6. Element (Richtung, oben, offen).
 * 3 = Landschaften (3.F, #1847): Kaktus (55) und Generator-Version `gen` in `reset` und Schnappschuss.
 * 4 = Welten-Ausbau 3.W2: Kerzenblock (56), Schild (57, Zustand = Textbaustein) und die Welthöhe 48 (Chunk-Ebene `cy` 2).
 * 5 = Tiefe Welten (#2230): Generator-Version 3, Welthöhe 64 (Chunk-Ebene `cy` 3). Nur Ereignisse solcher Welten tragen 5
 *     (`blockFormatOf`); alle übrigen bleiben bei 4, damit ältere Stände dort weiter mitspielen.
 * 6 = Öfen (#1802): Brennofen (58) und Backofen (59). Nur Ereignisse, die einen solchen Block setzen, tragen 6.
 * Ein Ereignis mit größerem `v` stammt von einem neueren Stand; der Empfänger zeigt dann
 * `KLOETZCHEN_NEWER_WORLD_NOTICE` statt still abzuweichen.
 */
export const KLOETZCHEN_BLOCK_FORMAT = 6;
/** Blockformat, das Ereignisse dieser Welt tragen. */
export const blockFormatOf = (doc: Pick<KloetzchenDocument, 'gen'>, deltas: readonly VoxelDeltaTuple[] = []): number =>
  deltas.some((d) => d[4] >= BLOCK_BRENNOFEN) ? 6 : doc.gen === 3 ? 5 : 4;
/**
 * Bau-Ereignis eines älteren Standes in einer tiefen Welt: Er kennt das Gelände nicht und würde an falschen Stellen bauen.
 * Im Welt-Raum verwirft das schon der Server, in anderen Räumen jedes Gerät.
 */
export function isOutdatedForDoc(event: unknown, doc: Pick<KloetzchenDocument, 'gen'>): boolean {
  if (doc.gen !== 3 || !event || typeof event !== 'object') return false;
  const e = event as { type?: unknown; v?: unknown };
  return (e.type === 'delta' || e.type === 'bau' || e.type === 'reset') && !(typeof e.v === 'number' && e.v >= 5);
}
export const KLOETZCHEN_NEWER_WORLD_NOTICE = 'Bitte neu laden, die Welt ist neuer.';
/** Ein Bau-Stapel trägt höchstens so viele Änderungen (wie `WORLD_BAU_MAX_DELTAS` im Server). */
export const KLOETZCHEN_BAU_MAX = 64;

export type KloetzchenNetEvent =
  | { type: 'delta'; delta: VoxelDeltaTuple; by: string; requiresBuildRight?: true; v?: number }
  /** Stapel von Änderungen vom Client (Vorlagen, später Bauwerkzeuge), höchstens `KLOETZCHEN_BAU_MAX`. */
  | { type: 'bau'; deltas: VoxelDeltaTuple[]; by: string; v?: number }
  | { type: 'deltas'; deltas: VoxelDeltaTuple[]; by: string }
  /** Bau-Rechte der Gäste; `guestTools` (3.E, #1845): auch die Bauwerkzeuge (Stufe „großbauen“), fehlt = nein. */
  | { type: 'setRights'; allowGuestsBuild: boolean; guestTools?: boolean; by: string }
  /** Neue Welt; `gen` 2 = Landschaften (3.F), fehlt = Version 1. Mit `gen` trägt das Ereignis `v`, damit ältere Stände neu laden. */
  | { type: 'reset'; seed: string; by: string; gen?: 2 | 3; v?: number }
  | { type: 'emote'; id: string; by: string }
  /** Fester Schnellsatz (#1868): nur die Nummer aus dem Katalog, nie Text. */
  | { type: 'phrase'; id: number; by: string }
  /** Highfive und Gruppen (#1870/#1871): immer an genau eine Person gerichtet, nur feste Bausteine. */
  | SocialEvent
  /** Mitnehmen an der Hand (#2064): gerichtet, nur feste Bausteine, nur in privaten Räumen (Server und Empfänger prüfen). */
  | GrabWire
  /** Tageszeit der Raumleitung (#1714): Phase 0..1, nur von ihr. */
  | { type: 'tag'; phase: number; by: string }
  /** Wetteruhr der Raumleitung (3.H, #1849): nur der Versatz (Uhr in ms), nie ein Zustand; nur von ihr. */
  | { type: 'wetter'; uhr: number; by: string }
  /** Gemeinsame Kiste (HUD H4 #1807): Umschlag eines Gasts an die Raumleitung bzw. neuer Stand von ihr. */
  | KisteNetEvent
  /** Gezähmte Tiere (3.G, #1846): Wunsch an die Raumleitung (`tier`), neuer Stand von ihr (`tiere`), Lage folgender Tiere (`tierlage`). */
  | TierNetEvent
  /** Klötzchen-Wesen (#2230): Lagen vom Gerät, das die Welt führt, etwa viermal je Sekunde. */
  | MobNetEvent
  /** Werkzeug in der Hand: nur die feste Kennung, beim Wechsel und an Neue; ältere Stände übergehen es. */
  | HandNetEvent;

export interface KloetzchenNetSnapshot {
  rev: number;
  seed: string;
  allowGuestsBuild: boolean;
  /** Gäste dürfen die Bauwerkzeuge benutzen (3.E, #1845); fehlt = nein. */
  guestTools?: true;
  deltas: VoxelDeltaTuple[];
  /**
   * WA-I1 (#1844): Die Änderungen passten nicht in eine Nachricht und fehlen deshalb (`deltas` leer). Der Empfänger
   * behält seine Blöcke; im Welt-Raum holt er sie je Chunk beim Server (`chunkNet.ts`).
   */
  blocksOmitted?: true;
  /** Gemeinsame Kiste der Raumleitung (H4 #1807): Nachzügler bekommen sie mit dem Snapshot. */
  kiste?: SharedState;
  /** Inhalt der gefüllten Kisten als Blöcke (3.C, #1843), Schlüssel „x,y,z“; fehlt ohne gefüllte Kiste. */
  kisten?: KistenInhalt;
  /** Gezähmte Tiere (3.G, #1846); fehlt ohne gezähmte Tiere. */
  tiere?: TameState;
  /** Generator-Version (3.F, #1847); fehlt = 1. */
  gen?: 2 | 3;
}

export interface KloetzchenRemoteDiagnostics {
  pos: Vec3;
  clip: string;
  action: string | null;
  grounded: boolean;
  hasPet: boolean;
  mode: WorldNetChannelMode;
}

export interface KloetzchenNetDiagnostics {
  localMemberId: string;
  hostMemberId: string | null;
  isHost: boolean;
  peers: readonly string[];
  mode: WorldNetChannelMode;
  fallbackForced: boolean;
  relayOnly: boolean;
  allowGuestsBuild: boolean;
  deltaCount: number;
  rev: number;
  remotePlayers: Readonly<Record<string, KloetzchenRemoteDiagnostics>>;
  /** Gemeinsame Kiste (H4 #1807), nur im Raum. */
  kiste?: KisteDiagnostics;
  /** Kisten als Blöcke im Raum (3.C, #1843): wie viele Kisten gerade verwaltet werden. */
  kisten?: number;
}

/** Wahr, wenn das Ereignis von einem neueren Blockformat stammt als dieser Client versteht. */
export function isNewerKloetzchenEvent(event: unknown): boolean {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const v = (event as Record<string, unknown>).v;
  return typeof v === 'number' && Number.isFinite(v) && v > KLOETZCHEN_BLOCK_FORMAT;
}

const isActorId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;

export function hasKloetzchenBuildPermission(
  allowGuestsBuild: boolean,
  actorId: string,
  hostMemberId: string | null,
): boolean {
  if (hostMemberId === null) return true;
  return allowGuestsBuild || actorId === hostMemberId;
}

const LOBBY_FIXED: readonly string[] = ['reset', 'setRights', 'delta', 'bau', 'deltas'];

/**
 * Treffpunkte, in denen nicht gebaut wird (Dorf), behalten unter Fremden ihr Gelände: Ereignisse, die es ändern, gelten dort
 * nicht, auch nicht von der Raumleitung.
 */
export const changesFixedGround = (event: unknown): boolean =>
  Boolean(event) && typeof event === 'object' && LOBBY_FIXED.includes((event as { type?: unknown }).type as string);

/** Ab so vielen Zeichen Änderungen schickt die Raumleitung den Schnappschuss ohne Blöcke (Nachricht höchstens 8 000). */
export const KLOETZCHEN_SNAPSHOT_DELTA_CHARS = 6_000;

export function snapshotFromKloetzchenDoc(doc: KloetzchenDocument, kiste?: SharedState): KloetzchenNetSnapshot {
  // Zu viele Änderungen für eine Nachricht: Startwert, Rechte und Kisten trotzdem schicken (früher kam gar nichts an).
  const fits = doc.deltas.length <= MAX_KLOETZCHEN_DELTAS && JSON.stringify(doc.deltas).length <= KLOETZCHEN_SNAPSHOT_DELTA_CHARS;
  return {
    rev: Math.max(1, Math.trunc(doc.rev)),
    seed: doc.seed,
    allowGuestsBuild: doc.allowGuestsBuild,
    ...(doc.guestTools ? { guestTools: true as const } : {}),
    deltas: fits ? doc.deltas.map(copyDelta) : [],
    ...(fits ? {} : { blocksOmitted: true as const }),
    ...(kiste ? { kiste } : {}),
    ...(doc.kisten && Object.keys(doc.kisten).length > 0 ? { kisten: structuredClone(doc.kisten) } : {}),
    ...tiereField(doc.tiere ? structuredClone(doc.tiere) : undefined),
    ...genField(doc),
  };
}

/** Kopie eines Deltas; das 6. Element (Zustand) bleibt nur, wenn es nicht 0 ist. */
function copyDelta(d: VoxelDeltaTuple): VoxelDeltaTuple {
  return d[5] ? [d[0], d[1], d[2], d[3], d[4], d[5]] : [d[0], d[1], d[2], d[3], d[4]];
}

export function isValidKloetzchenEvent(
  event: unknown,
  senderId: string,
  hostMemberId: string | null,
  allowGuestsBuild: boolean,
): event is KloetzchenNetEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  if (!isActorId(ev.by) || ev.by !== senderId) return false;
  if (ev.v !== undefined && (typeof ev.v !== 'number' || !Number.isInteger(ev.v) || ev.v < 1)) return false;
  if (isNewerKloetzchenEvent(ev)) return false; // neueres Format: nicht still anwenden (siehe `isNewerKloetzchenEvent`)

  if (ev.type === 'emote') return isEmoteId(ev.id);
  if (ev.type === 'phrase') return isPhraseId(ev.id);
  if (ev.type === 'hand') return isValidHandEvent(ev);
  if (isSocialType(ev.type)) return socialEventValid(ev, senderId, true);
  if (ev.type === GRAB_EVENT_TYPE) return grabEventValid(ev, senderId, true);
  if (ev.type === 'kiste-zug' || ev.type === 'kiste') return isValidKisteEvent(ev, senderId, hostMemberId);

  if (ev.type === 'tag') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return isDayPhase(ev.phase);
  }

  if (ev.type === 'wetter') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return isWetterUhr(ev.uhr);
  }

  if (ev.type === 'mobs') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return isValidMobList(ev.l);
  }
  // Treffer auf ein Wesen (Etappe 2): nur die Form; die Führung prüft Modus, Abstand und Takt.
  if (ev.type === 'mobtreffer') return isValidMobHit(ev);
  // Übergabe an eine neue Führung (Etappe 3): kommt nie von der Führung selbst; wann sie zählt, entscheidet die Bühne.
  if (ev.type === 'mobstand') return senderId !== hostMemberId && isValidMobHandover(ev);

  // Tiere (3.G): Wunsch und Lage prüfen nur die Form; den Stand schickt nur die Raumleitung.
  if (ev.type === 'tier') return isValidTierEvent(ev, senderId);
  if (ev.type === 'tierlage') return isValidTierlageEvent(ev, senderId);
  if (ev.type === 'tiere') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return isValidTameState(ev.state);
  }

  if (ev.type === 'setRights') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return typeof ev.allowGuestsBuild === 'boolean' && (ev.guestTools === undefined || typeof ev.guestTools === 'boolean');
  }

  if (ev.type === 'reset') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return typeof ev.seed === 'string' && ev.seed.length > 0 && ev.seed.length <= 48 && (ev.gen === undefined || ev.gen === 2 || ev.gen === 3);
  }

  if (ev.type === 'deltas') {
    // Stapel mit dem Stand einer Welt (vom Server im Namen der Raumleitung geschickt, #1672).
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return (
      Array.isArray(ev.deltas) &&
      ev.deltas.length > 0 &&
      ev.deltas.length <= KLOETZCHEN_DELTA_BATCH &&
      ev.deltas.every((d) => isValidKloetzchenDelta(d))
    );
  }

  if (ev.type === 'bau') {
    if (!hasKloetzchenBuildPermission(allowGuestsBuild, senderId, hostMemberId)) return false;
    return (
      Array.isArray(ev.deltas) &&
      ev.deltas.length > 0 &&
      ev.deltas.length <= KLOETZCHEN_BAU_MAX &&
      ev.deltas.every((d) => isValidKloetzchenDelta(d))
    );
  }

  if (ev.type === 'delta') {
    if (!hasKloetzchenBuildPermission(allowGuestsBuild, senderId, hostMemberId)) return false;
    return isValidKloetzchenDelta(ev.delta);
  }

  return false;
}

/** Größe eines Stapels beim Nachliefern des Weltstands. */
export const KLOETZCHEN_DELTA_BATCH = 250;

function isValidKloetzchenDelta(delta: unknown): delta is VoxelDeltaTuple {
  if (!isValidVoxelDelta(delta, DEEP_BOUNDS)) return false;
  const [cx, cy, cz, idx] = delta;
  const [lx, ly, lz] = indexToLocal(idx);
  const wx = cx * CHUNK_SIZE + lx;
  const wy = cy * CHUNK_SIZE + ly;
  const wz = cz * CHUNK_SIZE + lz;
  return !(
    wx < WORLD_MIN_X ||
    wx >= WORLD_MAX_X ||
    wy <= 0 ||
    wy >= KLOETZCHEN_WORLD_BOUNDS.maxY ||
    wz < WORLD_MIN_Z ||
    wz >= WORLD_MAX_Z
  );
}

export function applyKloetzchenEvent(
  doc: KloetzchenDocument,
  event: KloetzchenNetEvent,
  hostMemberId: string | null,
): KloetzchenDocument {
  if (!isValidKloetzchenEvent(event, event.by, hostMemberId, doc.allowGuestsBuild)) {
    return doc;
  }

  switch (event.type) {
    case 'setRights': {
      const { guestTools: _old, ...rest } = doc;
      void _old;
      return {
        ...rest,
        rev: doc.rev + 1,
        allowGuestsBuild: event.allowGuestsBuild,
        // Ein älterer Stand ohne Feld setzt die Werkzeuge zurück (sicherer Standard „bauen“).
        ...(event.guestTools === true && event.allowGuestsBuild ? { guestTools: true as const } : {}),
      };
    }
    case 'reset':
      return {
        ...createStarterKloetzchenDoc(event.seed || DEFAULT_KLOETZCHEN_SEED, true, genOfDoc(genField(event))),
        rev: doc.rev + 1,
        allowGuestsBuild: doc.allowGuestsBuild,
      };
    case 'delta':
      return appendDeltaToDoc(doc, event.delta);
    case 'deltas':
    case 'bau':
      return appendDeltasToDoc(doc, event.deltas);
    case 'emote':
    case 'phrase':
    case 'highfive':
    case 'highfive-ja':
    case 'group-invite':
    case 'group-ja':
    case 'group':
    case 'group-leave':
    case 'group-room':
    case 'grab':
    case 'tag':
    case 'wetter':
    case 'kiste-zug':
    case 'kiste':
    case 'tier':
    case 'tierlage':
    case 'mobs':
    case 'mobtreffer':
    case 'mobstand':
    case 'hand':
      return doc;
    case 'tiere': {
      // Neuer Stand der Raumleitung übernimmt die Tiere ganz (sie hat entschieden).
      const { tiere: _old, ...rest } = doc;
      void _old;
      return { ...rest, rev: doc.rev + 1, ...tiereField(parseTameState(event.state)) };
    }
  }
}

export function isValidKloetzchenSnapshot(raw: unknown): raw is KloetzchenNetSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.rev !== 'number' || !Number.isInteger(obj.rev) || obj.rev < 1) return false;
  if (typeof obj.seed !== 'string' || obj.seed.length === 0 || obj.seed.length > 48) return false;
  if (typeof obj.allowGuestsBuild !== 'boolean') return false;
  if (obj.guestTools !== undefined && obj.guestTools !== true) return false;
  if (!Array.isArray(obj.deltas) || obj.deltas.length > MAX_KLOETZCHEN_DELTAS) return false;
  if (obj.kiste !== undefined && !isValidSharedState(KLOETZCHEN_HUD, obj.kiste, [KISTE_ID])) return false;
  if (obj.kisten !== undefined && !isValidKisten(obj.kisten)) return false;
  if (obj.tiere !== undefined && !isValidTameState(obj.tiere)) return false;
  if (obj.gen !== undefined && obj.gen !== 2 && obj.gen !== 3) return false;
  if (obj.blocksOmitted !== undefined && (obj.blocksOmitted !== true || obj.deltas.length > 0)) return false;
  return obj.deltas.every((d) => isValidVoxelDelta(d, voxelBoundsFor(genOfDoc(genField(obj)), true)));
}

export function mergeKloetzchenSnapshot(
  current: KloetzchenDocument,
  incoming: KloetzchenNetSnapshot,
): KloetzchenDocument {
  if (incoming.rev < current.rev) return current;
  const kisten = incoming.kisten ? parseKisten(incoming.kisten) : undefined;
  return {
    v: kisten && Object.keys(kisten).length > 0 ? 2 : 1,
    rev: incoming.rev,
    seed: incoming.seed,
    allowGuestsBuild: incoming.allowGuestsBuild,
    ...(incoming.guestTools ? { guestTools: true as const } : {}),
    // Ohne Blöcke (zu groß für eine Nachricht): die eigenen behalten, im Welt-Raum kommen sie je Chunk vom Server.
    deltas: incoming.blocksOmitted ? current.deltas.map(copyDelta) : incoming.deltas.map(copyDelta),
    ...(kisten && Object.keys(kisten).length > 0 ? { kisten } : {}),
    // Tiere kommen mit dem Schnappschuss der Raumleitung; ein Stand ohne Feld (älterer Client) behält die eigenen.
    ...tiereField(incoming.tiere !== undefined ? parseTameState(incoming.tiere) : current.tiere),
    // Die Welt der Raumleitung bestimmt das Gelände; ohne Feld ist es Version 1.
    ...genField(incoming),
    // Den Spielmodus führt im Raum der Server (#2230); das eigene Dokument behält seinen.
    ...modusField(current),
    // Öfen und Werkbankstufen (#1802) führt ebenfalls der Server (`worldOfen`), nie der Schnappschuss.
    ...ofenFields(current),
  };
}
