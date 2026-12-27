import { useSyncExternalStore } from 'react';
import { deriveKeys, keysFromCode, NARRENHOF_SALT, open, parseCode, randomCode, seal, type VaultKeys } from './crypto';
import { joinEntries, openPart, PARTS_MAX, sealPart, splitEntries, type BlockParts, type PartContent } from './parts';

/**
 * Sicherung über Geräte hinweg (W-018, W-050), ohne Konto.
 *
 * - **Rettungscode:** 16 Zeichen, gilt für die ganze Plattform. Jedes Spiel leitet daraus mit
 *   eigenem Salt eine eigene Kennung und einen eigenen Schlüssel ab und legt einen eigenen Block
 *   ab; der Server sieht nur verschlüsselte Daten (`PUT/GET /sicherung/<Kennung>`).
 * - **Abgleich:** holen, mit dem eigenen Stand zusammenführen, zurückschreiben.
 * - **Passkey:** Ein Passkey mit PRF-Erweiterung liefert ein zweites Geheimnis. Darunter liegt
 *   verschlüsselt nur der Rettungscode – so holt ein neues Gerät den Code per Fingerabdruck
 *   statt per Abtippen. Wo PRF fehlt, bleibt der Code.
 */

/** Was ein Spiel beisteuert. Der Baustein kennt seine Daten nicht. */
export interface SyncBlock<T> {
  salt: string;
  /** Feldname im verschlüsselten Block, z. B. `progress`. */
  field: string;
  serverUrl(): string | null;
  read(): T;
  /** Wirft nicht, sondern macht aus fremden Daten einen gültigen Stand. */
  sanitize(value: unknown): T;
  merge(remote: T, local: T): T;
  write(value: T): void;
  same(a: T, b: T): boolean;
  /** Darf der Block über seine Größe hinauswachsen (`parts.ts`)? `keys`: Kennung und Schlüssel des Teils mit dieser Nummer. */
  parts?: BlockParts<T> & { keys(index: number): Promise<VaultKeys> };
}

/** Alle Blöcke der Plattform: Sie alle belegen einen Code und werden beim Abgleich mit angefasst. */
const KNOWN_SALTS = [NARRENHOF_SALT, 'brett-und-blatt/drachenspiel-sicherung/v1', 'brett-und-blatt/spieler-sicherung/v1'];
export const DRACHENSPIEL_SALT = KNOWN_SALTS[1]!;
export const PLAYER_SALT = KNOWN_SALTS[2]!;

const KEY = 'brett-und-blatt:farbensortierer:sicherung';

export interface SyncState {
  code: string | null;
  /** Letzter erfolgreicher Abgleich (ms). */
  lastSync: number | null;
  /**
   * Passkeys, die von diesem Gerät aus angelegt oder benutzt wurden (Kennungen als Base64url).
   * Es dürfen beliebig viele sein – etwa einer in iCloud, einer bei Google, ein Sicherheitsschlüssel.
   * Jeder hat sein eigenes Schloss beim Server, darin jeweils der Rettungscode.
   */
  passkeys: string[];
  busy: boolean;
  error: string | null;
  /** Der letzte Abgleich traf auf eine gelöschte Sicherung: Der Pass wurde auf einem anderen Gerät überall gelöscht. */
  deleted?: boolean;
}

/** Platzhalter für einen Passkey aus der ersten Fassung (Kennung unbekannt). */
const LEGACY_PASSKEY = 'alt';

let state: SyncState = loadState();
const listeners = new Set<() => void>();

function loadState(): SyncState {
  const base: SyncState = { code: null, lastSync: null, passkeys: [], busy: false, error: null };
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<SyncState> | null;
    if (!raw) return base;
    return {
      ...base,
      code: typeof raw.code === 'string' ? parseCode(raw.code) : null,
      lastSync: typeof raw.lastSync === 'number' ? raw.lastSync : null,
      passkeys: Array.isArray(raw.passkeys)
        ? raw.passkeys.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,400}$/.test(id)).slice(0, 50)
        : (raw as { passkey?: unknown }).passkey === true
          ? [LEGACY_PASSKEY]
          : [],
    };
  } catch {
    return base;
  }
}

function setState(patch: Partial<SyncState>): void {
  state = { ...state, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ code: state.code, lastSync: state.lastSync, passkeys: state.passkeys }));
  } catch {
    // ohne Speicher gilt die Verbindung bis zum Neuladen
  }
  for (const listener of listeners) listener();
}

/** Stand der Sicherung außerhalb von React, z. B. um nach einem Abgleich zu fragen, ob der Pass gelöscht wurde. */
export const syncState = (): SyncState => state;

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

/** Der Rettungscode dieses Geräts, außerhalb von React. */
export function currentSyncCode(): string | null {
  return state.code;
}

/** Gibt es einen Spieleserver? Ohne ihn bleibt nur der Sicherungstext. */
export function syncAvailable(block: { serverUrl: Server }): boolean {
  return block.serverUrl() !== null;
}

export class SyncError extends Error {}

/** Eine neuere Fassung der App hat den Block in einer Form geschrieben, die diese nicht kennt: nicht anfassen, sonst ginge er verloren. */
export class SyncNewerError extends SyncError {
  constructor() {
    super('Diese Sicherung stammt aus einer neueren Fassung der App. Bitte die Seite neu laden.');
  }
}

/** Der Pass wurde überall gelöscht: Dieses Gerät soll nichts mehr hochladen. */
export class SyncDeletedError extends SyncError {
  constructor() {
    super('Dieser Pass wurde gelöscht.');
  }
}

/** Der Block passt nicht mehr in die Sicherung: Er bleibt auf dem Gerät, wird aber nicht gesichert, bis er wieder kleiner ist. */
export class SyncTooLargeError extends SyncError {
  constructor() {
    super('Diese Daten sind für die Sicherung zu groß geworden.');
  }
}

const OFFLINE = 'Keine Verbindung zum Spieleserver. Später noch einmal versuchen.';

// ---------------------------------------------------------------- Server

interface Remote {
  data: string;
  rev: number;
}

type Server = () => string | null;

async function request(serverUrl: Server, id: string, init?: RequestInit): Promise<Response> {
  const server = serverUrl();
  if (!server) throw new SyncError('Diese Fassung kennt keinen Spieleserver.');
  try {
    return await fetch(`${server}/sicherung/${id}`, { cache: 'no-store', ...init });
  } catch {
    throw new SyncError(OFFLINE);
  }
}

/** Liest eine Sicherung. `note`: Kennung merken (Teilblöcke nicht, sie stehen im Hauptblock und würden die Liste füllen). */
export async function fetchRemote(serverUrl: Server, id: string, note = true): Promise<Remote | null> {
  const res = await request(serverUrl, id);
  if (res.status === 404) {
    if (note) markKnown(id, false);
    return null;
  }
  if (res.status === 429) throw new SyncError('Zu viele Fehlversuche von diesem Anschluss. Bitte in einer Stunde noch einmal versuchen.');
  if (!res.ok) throw new SyncError(OFFLINE);
  const remote = (await res.json()) as Remote;
  if (remote.data === REVOKED) throw new SyncError('Diese Rettungskarte gilt nicht mehr. Frag nach der neuen.');
  if (remote.data === DELETED) throw new SyncDeletedError();
  if (note) markKnown(id, true);
  return remote;
}

/** Inhalt einer widerrufenen Sicherung (#734); muss zu `BACKUP_REVOKED` im Server passen. */
const REVOKED = 'WIDERRUFEN';
/** Vermerk einer gelöschten Sicherung; muss zu `BACKUP_DELETED` im Server passen. */
const DELETED = 'GELOESCHT';

/** Fehler zu einer Antwort 410: gelöscht oder widerrufen. */
async function gone(res: Response): Promise<SyncError> {
  const body = (await res.json().catch(() => ({}))) as { error?: unknown };
  return body.error === 'deleted' ? new SyncDeletedError() : new SyncError('Diese Rettungskarte gilt nicht mehr.');
}

/** Widerruft eine Sicherung (neue Rettungskarte, #734): Danach öffnet der alte Code nichts mehr und nimmt keinen Stand mehr an. */
export async function revokeRemote(serverUrl: Server, id: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await fetchRemote(serverUrl, id).catch((error: unknown) => {
      if (error instanceof SyncDeletedError || (error instanceof SyncError && error.message.startsWith('Diese Rettungskarte gilt nicht mehr'))) return 'revoked' as const;
      throw error;
    });
    if (current === 'revoked') return;
    if (await putRemote(serverUrl, id, REVOKED, current?.rev ?? 0)) return;
  }
  throw new SyncError('Die alte Rettungskarte ließ sich nicht sperren. Später noch einmal versuchen.');
}

/**
 * Löscht eine Sicherung („Pass überall löschen“): Der Server ersetzt den Block durch einen leeren Vermerk und nimmt keinen
 * Stand mehr an; andere Geräte bekommen beim nächsten Abgleich `SyncDeletedError`. Auch eine noch nie angelegte Kennung wird
 * belegt, damit kein zweites Gerät sie nachträglich füllt. Schon gelöscht oder widerrufen gilt als Erfolg. Gelesen wird nie
 * vorher (ein Lesen ins Leere zählte als Fehlversuch). Antwort `false`: Unter dieser Kennung lag noch nie etwas.
 */
export async function deleteRemote(serverUrl: Server, id: string): Promise<boolean> {
  let rev = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await request(serverUrl, id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: DELETED, rev }) });
    if (res.ok || res.status === 410) {
      markKnown(id, false);
      return !(res.ok && rev === 0);
    }
    if (res.status === 429) throw new SyncError('Zu viele Anfragen von diesem Anschluss. Bitte etwas warten und noch einmal versuchen.');
    if (res.status !== 409) throw new SyncError(OFFLINE);
    const body = (await res.json().catch(() => ({}))) as { rev?: unknown };
    rev = typeof body.rev === 'number' ? body.rev : 0;
  }
  throw new SyncError('Andere Geräte schreiben gerade gleichzeitig. Gleich noch einmal versuchen.');
}

/**
 * Sicherungen, von denen dieses Gerät weiß, dass es sie beim Server gibt (#749). Für sie darf es lesen; für alle anderen
 * schreibt es zuerst („anlegen oder Konflikt“), denn jedes Lesen einer nicht vorhandenen Sicherung zählt der Server als
 * Fehlversuch – an einer Schule hinter einer Adresse wären die schnell aufgebraucht.
 */
const KNOWN_IDS_KEY = 'brett-und-blatt:sicherung-bekannt';
const KNOWN_IDS_MAX = 400;
let knownIds: Set<string> | null = null;

function known(): Set<string> {
  if (knownIds) return knownIds;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KNOWN_IDS_KEY) ?? '[]') as unknown;
    knownIds = new Set(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)) : []);
  } catch {
    knownIds = new Set();
  }
  return knownIds;
}

function markKnown(id: string, exists: boolean): void {
  const set = known();
  if (exists === set.has(id)) return;
  if (exists) set.add(id);
  else set.delete(id);
  try {
    window.localStorage.setItem(KNOWN_IDS_KEY, JSON.stringify([...set].slice(-KNOWN_IDS_MAX)));
  } catch {
    // ohne Speicher wird nur öfter geschrieben statt gelesen
  }
}

/** Schreiben mit Stand `rev`: angelegt bzw. gespeichert, oder der aktuelle Stand des Servers (Konflikt). Zählt nie als Fehlversuch. */
async function putOrConflict(serverUrl: Server, id: string, data: string, rev: number): Promise<{ ok: true } | { ok: false; remote: Remote | null }> {
  const res = await request(serverUrl, id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, rev }) });
  if (res.status === 410) throw await gone(res);
  if (res.status === 409) {
    const body = (await res.json().catch(() => ({}))) as Partial<Remote>;
    if (body.data === REVOKED) throw new SyncError('Diese Rettungskarte gilt nicht mehr.');
    return { ok: false, remote: typeof body.data === 'string' && typeof body.rev === 'number' ? { data: body.data, rev: body.rev } : null };
  }
  if (!res.ok) throw new SyncError(OFFLINE);
  return { ok: true };
}

/** Schreibt; true bei Erfolg, false wenn inzwischen ein anderes Gerät geschrieben hat. */
export async function putRemote(serverUrl: Server, id: string, data: string, rev: number): Promise<boolean> {
  const res = await request(serverUrl, id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, rev }) });
  if (res.status === 409) return false;
  if (res.status === 410) throw await gone(res);
  if (!res.ok) throw new SyncError(OFFLINE);
  return true;
}

async function openBlock<T>(block: SyncBlock<T>, keys: VaultKeys, data: string): Promise<T> {
  const value = await openHead(keys, data);
  try {
    return block.sanitize(value[block.field]);
  } catch {
    throw new SyncError(UNREADABLE);
  }
}

const UNREADABLE = 'Die Sicherung lässt sich mit diesem Code nicht öffnen.';
/** Form der Blöcke, die diese Fassung lesen und schreiben kann. */
const BLOCK_VERSION = 1;

async function openHead(keys: VaultKeys, data: string): Promise<Record<string, unknown>> {
  let value: Record<string, unknown>;
  try {
    value = ((await open(keys, data)) ?? {}) as Record<string, unknown>;
  } catch {
    throw new SyncError(UNREADABLE);
  }
  if (typeof value.v === 'number' && value.v > BLOCK_VERSION) throw new SyncNewerError();
  return value;
}

/** Gehört der Code zu irgendeinem Spiel? Ein Lesezugriff hält dessen Block zugleich am Leben. */
async function touchOtherBlocks(serverUrl: Server, code: string, salt: string): Promise<boolean> {
  let found = false;
  for (const other of KNOWN_SALTS) {
    if (other === salt) continue;
    const keys = await keysFromCode(code, other);
    if (await fetchRemote(serverUrl, keys.id)) found = true;
  }
  return found;
}

/** Größter Block, den der Server annimmt (Base64-Länge, `BACKUP_MAX_BYTES` in `packages/online`). */
export const SYNC_BLOCK_MAX_BYTES = 64 * 1024;

/**
 * Gleicht einen Block mit fertigen Schlüsseln ab: holen, zusammenführen, zurückschreiben (bei gleichzeitigem
 * Schreiben erneut). `missingIsError`: Fehlt der Block beim Server, ist das ein Fehler (falsch abgeschriebener Code).
 */
export async function syncBlockWithKeys<T>(block: SyncBlock<T>, keys: VaultKeys, missingIsError: boolean): Promise<void> {
  if (block.parts && !missingIsError) return syncSplittable(block, block.parts, keys);
  // Unbekannt und kein eingetippter Code (#749): erst anlegen. Gibt es den Block schon, liefert der Konflikt seinen Stand –
  // ohne dass ein Lesen ins Leere als Fehlversuch zählt.
  let first: Remote | null | undefined;
  if (!missingIsError && !known().has(keys.id)) {
    const sealed = await seal(keys, { v: 1, [block.field]: block.read() });
    if (sealed.length > SYNC_BLOCK_MAX_BYTES) throw new SyncTooLargeError();
    const tried = await putOrConflict(block.serverUrl, keys.id, sealed, 0);
    markKnown(keys.id, true);
    if (tried.ok) return;
    first = tried.remote;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const remote = first !== undefined && attempt === 0 ? first : await fetchRemote(block.serverUrl, keys.id);
    if (!remote && missingIsError) throw new SyncError('Zu diesem Code gibt es keine Sicherung. Bitte genau abschreiben.');
    const remoteValue = remote ? await openBlock(block, keys, remote.data) : null;
    const merged = remoteValue ? block.merge(remoteValue, block.read()) : block.read();
    block.write(merged);
    if (remoteValue && block.same(merged, remoteValue)) return;
    const sealed = await seal(keys, { v: 1, [block.field]: merged });
    if (sealed.length > SYNC_BLOCK_MAX_BYTES) throw new SyncTooLargeError();
    if (await putRemote(block.serverUrl, keys.id, sealed, remote?.rev ?? 0)) return;
  }
  throw new SyncError('Andere Geräte schreiben gerade gleichzeitig. Gleich noch einmal versuchen.');
}

// ---------------------------------------------------------------- Blöcke, die in Teile wachsen dürfen (`parts.ts`)

/** Angabe im bisherigen Block: Zahl der Teile (0 = alles steht im Block selbst) und je Teil sein Stand beim Server. */
interface PartsInfo {
  count: number;
  revs: number[];
}

/** Zuletzt gesehene Teile (nur im Arbeitsspeicher): Steht im Block noch derselbe Stand, muss der Teil nicht neu geholt werden. */
const seenParts = new Map<string, PartContent & { rev: number }>();

/** Für Proben: ein frisch geladenes Gerät (was im Gerätespeicher steht, bleibt). */
export function forgetSeenParts(): void {
  seenParts.clear();
  knownIds = null;
}

function readPartsInfo(value: unknown): PartsInfo | null {
  const raw = value as Partial<PartsInfo> | null | undefined;
  if (!raw || typeof raw !== 'object') return null;
  if (!Number.isInteger(raw.count) || raw.count! < 0 || raw.count! > PARTS_MAX || (raw.count! & (raw.count! - 1)) !== 0) throw new SyncError(UNREADABLE);
  return { count: raw.count!, revs: Array.isArray(raw.revs) ? raw.revs.map((r) => (typeof r === 'number' ? r : 0)) : [] };
}

/** Ein anderes Gerät war schneller: von vorn, mit dessen Stand. */
class RaceError extends Error {}

async function syncSplittable<T>(block: SyncBlock<T>, parts: NonNullable<SyncBlock<T>['parts']>, keys: VaultKeys): Promise<void> {
  const whole = (value: T, info: PartsInfo) => seal(keys, { v: BLOCK_VERSION, [block.field]: value, teile: info });
  const pointer = (info: PartsInfo) => seal(keys, { v: BLOCK_VERSION, teile: info });
  const partKeys = new Map<number, VaultKeys>();
  const keysOf = async (index: number): Promise<VaultKeys> => {
    const known = partKeys.get(index) ?? (await parts.keys(index));
    partKeys.set(index, known);
    return known;
  };
  const remember = async (partKey: VaultKeys, remote: Remote): Promise<PartContent & { rev: number }> => {
    let content: PartContent;
    try {
      content = await openPart(partKey, remote.data);
    } catch {
      throw new SyncError(UNREADABLE);
    }
    const seen = { ...content, rev: remote.rev };
    seenParts.set(partKey.id, seen);
    return seen;
  };
  /** Holt einen Teil; `rev` ist sein Stand laut Block. */
  const loadPart = async (index: number, rev: number | undefined) => {
    const partKey = await keysOf(index);
    const seen = seenParts.get(partKey.id);
    if (seen && seen.rev === rev) return seen;
    const remote = await fetchRemote(block.serverUrl, partKey.id, false);
    if (remote) return remember(partKey, remote);
    seenParts.delete(partKey.id);
    return null;
  };
  /** So viele Teile gibt es mindestens, auch wenn der Block sie (noch) nicht nennt, weil ein Gerät mitten im Abgleich abbrach. */
  let found = 0;
  /** Schreibt einen Teil auf dem zuletzt gesehenen Stand. */
  const writePart = async (index: number, content: PartContent, sealed: string): Promise<void> => {
    const partKey = await keysOf(index);
    const rev = seenParts.get(partKey.id)?.rev ?? 0;
    const tried = await putOrConflict(block.serverUrl, partKey.id, sealed, rev);
    if (!tried.ok) {
      seenParts.delete(partKey.id);
      if (tried.remote) found = Math.max(found, (await remember(partKey, tried.remote)).count);
      throw new RaceError();
    }
    seenParts.set(partKey.id, { ...content, rev: rev + 1 });
  };

  let first: Remote | null | undefined;
  if (!known().has(keys.id)) {
    // Unbekannt: erst anlegen statt lesen (#749). Passt der Stand nicht hinein, legt es den Block leer an; die Teile folgen.
    const local = block.read();
    const sealed = await whole(local, { count: 0, revs: [] });
    const fits = sealed.length <= SYNC_BLOCK_MAX_BYTES;
    const data = fits ? sealed : await pointer({ count: 0, revs: [] });
    const tried = await putOrConflict(block.serverUrl, keys.id, data, 0);
    markKnown(keys.id, true);
    if (tried.ok && fits) return;
    first = tried.ok ? { data, rev: 1 } : tried.remote;
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const head: Remote | null = first !== undefined ? first : await fetchRemote(block.serverUrl, keys.id);
    first = undefined;
    const headValue = head ? await openHead(keys, head.data) : null;
    const info = readPartsInfo(headValue?.teile);
    let headRev = head?.rev ?? 0;
    const writeHead = async (data: string): Promise<void> => {
      const tried = await putOrConflict(block.serverUrl, keys.id, data, headRev);
      if (!tried.ok) {
        first = tried.remote;
        throw new RaceError();
      }
      headRev += 1;
    };

    try {
      // Wie viele Teile gibt es? Fehlt die Angabe, hat eine ältere Fassung den Block geschrieben: Dann weiß es der erste Teil.
      let count = Math.max(info?.count ?? 0, found);
      if (head && !info) {
        const partKey = await keysOf(0);
        const empty: PartContent = { count: 0, text: '[]' };
        const tried = await putOrConflict(block.serverUrl, partKey.id, await sealPart(partKey, empty), 0);
        if (tried.ok) seenParts.set(partKey.id, { ...empty, rev: 1 });
        else if (tried.remote) count = Math.max(count, (await remember(partKey, tried.remote)).count);
      }
      const loaded: ((PartContent & { rev: number }) | null)[] = [];
      for (let i = 0; i < count; i++) {
        const part = await loadPart(i, info?.revs[i]);
        loaded.push(part);
        if (part && part.count > count) count = part.count;
      }

      const inHead = headValue && headValue[block.field] !== undefined ? block.sanitize(headValue[block.field]) : null;
      const remotes: T[] = inHead === null ? [] : [inHead];
      if (count > 0) for (const entries of joinEntries(loaded.flatMap((part) => (part ? [part.text] : [])))) remotes.push(block.sanitize(parts.fromEntries(entries)));
      let merged = block.read();
      for (const remote of remotes) merged = block.merge(remote, merged);
      block.write(merged);

      if (count === 0) {
        if (inHead !== null && info && block.same(merged, inHead)) return;
        const sealed = await whole(merged, { count: 0, revs: [] });
        if (sealed.length <= SYNC_BLOCK_MAX_BYTES) {
          await writeHead(sealed);
          return;
        }
      }

      // In Teilen: erst neue Teile, dann ihre Zahl, dann die alten Teile kürzen. So ist jeder Eintrag zu jeder Zeit auffindbar.
      const entries = parts.toEntries(merged);
      let next = Math.max(1, count);
      let writes: { index: number; content: PartContent; sealed: string }[] = [];
      for (;;) {
        const texts = splitEntries(entries, next);
        writes = [];
        let fits = true;
        for (let i = 0; i < next && fits; i++) {
          const before = i < count ? loaded[i] : null;
          if (before && before.text === texts[i] && (i > 0 || before.count === next)) continue;
          const content = { count: next, text: texts[i]! };
          const sealed = await sealPart(await keysOf(i), content);
          fits = sealed.length <= SYNC_BLOCK_MAX_BYTES;
          writes.push({ index: i, content, sealed });
        }
        if (fits) break;
        if (next >= PARTS_MAX) throw new SyncTooLargeError();
        next *= 2;
      }
      const revsNow = async (): Promise<number[]> => {
        const revs: number[] = [];
        for (let i = 0; i < next; i++) revs.push(seenParts.get((await keysOf(i)).id)?.rev ?? 0);
        return revs;
      };
      for (const w of writes.filter((x) => x.index >= count)) await writePart(w.index, w.content, w.sealed);
      if (next > count) await writeHead(await pointer({ count: next, revs: await revsNow() }));
      const old = writes.filter((x) => x.index < count);
      for (const w of old) await writePart(w.index, w.content, w.sealed);
      const revs = await revsNow();
      const stale = next > count ? old.length > 0 : !info || inHead !== null || info.count !== next || JSON.stringify(info.revs) !== JSON.stringify(revs);
      if (stale) await writeHead(await pointer({ count: next, revs }));
      return;
    } catch (error) {
      if (!(error instanceof RaceError)) throw error;
    }
  }
  throw new SyncError('Andere Geräte schreiben gerade gleichzeitig. Gleich noch einmal versuchen.');
}

/** Ein Abgleich über den Rettungscode. */
async function syncWith<T>(block: SyncBlock<T>, code: string, requireExisting: boolean): Promise<void> {
  const keys = await keysFromCode(code, block.salt);
  // Nur beim Eintippen eines Codes nachsehen, ob er zu einem anderen Spiel gehört (#749): Jedes Lesen ins Leere zählt beim
  // Server als Fehlversuch, und der Abgleich läuft oft.
  const others = requireExisting ? await touchOtherBlocks(block.serverUrl, code, block.salt) : false;
  await syncBlockWithKeys(block, keys, requireExisting && !others);
}

async function run(task: () => Promise<void>): Promise<boolean> {
  if (state.busy) return false;
  setState({ busy: true, error: null, deleted: false });
  try {
    await task();
    setState({ busy: false, lastSync: Date.now() });
    return true;
  } catch (error) {
    setState({ busy: false, error: error instanceof SyncError ? error.message : 'Das hat nicht geklappt. Später noch einmal versuchen.', deleted: error instanceof SyncDeletedError });
    return false;
  }
}

// ---------------------------------------------------------------- Bedienung

/** Legt eine neue Sicherung mit frischem Code an und lädt den Stand dieses Geräts hoch. */
export function createSync<T>(block: SyncBlock<T>): Promise<boolean> {
  return run(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = randomCode();
      const keys = await keysFromCode(code, block.salt);
      if (await fetchRemote(block.serverUrl, keys.id)) continue;
      if (!(await putRemote(block.serverUrl, keys.id, await seal(keys, { v: 1, [block.field]: block.read() }), 0))) continue;
      setState({ code, passkeys: [] });
      return;
    }
    throw new SyncError('Kein freier Code gefunden. Noch einmal versuchen.');
  });
}

/** Verbindet dieses Gerät mit einer vorhandenen Sicherung und führt beide Stände zusammen. */
export function connectSync<T>(block: SyncBlock<T>, input: string): Promise<boolean> {
  const code = parseCode(input);
  if (!code) {
    setState({ error: 'Der Code hat 16 Zeichen (Buchstaben und Ziffern 2–9). Bitte genau abschreiben.' });
    return Promise.resolve(false);
  }
  return run(async () => {
    await syncWith(block, code, true);
    setState({ code, passkeys: [] });
  });
}

/** Abgleich jetzt. */
export function syncNow<T>(block: SyncBlock<T>): Promise<boolean> {
  const code = state.code;
  if (!code || !block.serverUrl()) return Promise.resolve(false);
  return run(() => syncWith(block, code, false));
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Abgleich in Kürze (mehrere Anlässe kurz hintereinander ergeben einen Abgleich). */
export function scheduleSync<T>(block: SyncBlock<T>, delayMs = 1500): void {
  if (!state.code || !block.serverUrl() || typeof window === 'undefined') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (state.busy) scheduleSync(block, delayMs);
    else void syncNow(block);
  }, delayMs);
}

/** Trennt dieses Gerät von der Sicherung. Der Stand hier und die Sicherung bleiben. */
export function disconnectSync(): void {
  setState({ code: null, lastSync: null, passkeys: [], error: null });
}

export function clearSyncError(): void {
  if (state.error) setState({ error: null });
}

/** Adresse, die den Code mitbringt (für QR-Code und Teilen). */
export function syncLink(code: string, gameId: string): string {
  return `${window.location.origin}${window.location.pathname}#/neu/${gameId}?sicherung=${code}`;
}

/** Code aus der aufgerufenen Adresse (QR-Code gescannt); entfernt ihn danach aus der Adresszeile. */
export function takeLinkCode(): string | null {
  const hash = window.location.hash;
  const match = /[?&]sicherung=([^&]+)/.exec(hash);
  if (!match) return null;
  const code = parseCode(decodeURIComponent(match[1]!));
  const cleaned = hash.replace(/([?&])sicherung=[^&]*&?/, '$1').replace(/[?&]$/, '');
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${cleaned}`);
  return code;
}

// ---------------------------------------------------------------- Passkey (WebAuthn PRF)

interface PrfOutputs {
  enabled?: boolean;
  results?: { first?: ArrayBuffer | ArrayBufferView };
}

async function prfSalt(): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('brett-und-blatt/narrenhof-passkey/v1')));
}

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

function toBase64Url(bytes: ArrayBuffer): string {
  let binary = '';
  for (const b of new Uint8Array(bytes)) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
}

function rememberPasskey(list: string[], rawId: ArrayBuffer): string[] {
  const id = toBase64Url(rawId);
  return [...list.filter((p) => p !== id), id].slice(-50);
}

function prfBytes(out: PrfOutputs | undefined): Uint8Array | null {
  const first = out?.results?.first;
  if (!first) return null;
  return first instanceof ArrayBuffer ? new Uint8Array(first) : new Uint8Array(first.buffer, first.byteOffset, first.byteLength);
}

/** Kann dieser Browser Passkeys mit PRF? 'maybe': unbekannt, erst beim Versuch klar. */
export async function passkeySupport(): Promise<'yes' | 'maybe' | 'no'> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials || !window.isSecureContext) return 'no';
  const pkc = window.PublicKeyCredential as unknown as { getClientCapabilities?: () => Promise<Record<string, boolean>> };
  try {
    const caps = await pkc.getClientCapabilities?.();
    if (caps && 'extension:prf' in caps) return caps['extension:prf'] ? 'yes' : 'no';
  } catch {
    // unbekannt
  }
  return 'maybe';
}

const NO_PRF = 'Dieser Browser oder Passkey-Speicher kann die nötige Erweiterung (PRF) noch nicht. Nimm hier bitte den Rettungscode.';

function passkeyError(error: unknown): never {
  if (error instanceof SyncError) throw error;
  const name = (error as { name?: string })?.name;
  if (name === 'InvalidStateError') throw new SyncError('In diesem Passkey-Speicher gibt es schon einen Passkey für deine Sicherung. Wähle beim Anlegen einen anderen Speicher (z. B. Handy, Sicherheitsschlüssel).');
  if (name === 'NotAllowedError' || name === 'AbortError') throw new SyncError('Abgebrochen.');
  if (name === 'NotSupportedError') throw new SyncError(NO_PRF);
  // Alles andere nicht als „PRF fehlt“ ausgeben, sondern mit Fehlername, damit die Ursache sichtbar bleibt.
  throw new SyncError(`Der Passkey konnte nicht angelegt werden (${name ?? 'unbekannter Fehler'}). Nimm hier bitte den Rettungscode.`);
}

/**
 * Legt einen (weiteren) Passkey an und hinterlegt darunter verschlüsselt den Rettungscode.
 * Schon bekannte Passkeys werden ausgeschlossen, damit derselbe Speicher keinen zweiten bekommt.
 */
export function createPasskey(serverUrl: Server): Promise<boolean> {
  const code = state.code;
  if (!code) return Promise.resolve(false);
  return run(async () => {
    const salt = await prfSalt();
    let secret: Uint8Array | null = null;
    let rawId: ArrayBuffer | null = null;
    const label = `Brett & Blatt-Sicherung (${new Date().toLocaleDateString('de-DE')})`;
    const known = state.passkeys.filter((id) => id !== LEGACY_PASSKEY);
    try {
      const credential = (await navigator.credentials.create({
        publicKey: {
          rp: { name: 'Brett & Blatt' },
          user: { id: random(16), name: label, displayName: label },
          excludeCredentials: known.map((id) => ({ type: 'public-key' as const, id: fromBase64Url(id) as BufferSource })),
          challenge: random(32),
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
          // Nur „PRF anmelden“: Viele Speicher (Windows Hello, Sicherheitsschlüssel, Safari) lehnen
          // eine Auswertung schon beim Anlegen ab oder liefern sie nicht; die kommt dann beim Anmelden.
          extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
        },
      })) as PublicKeyCredential | null;
      if (!credential) throw new SyncError('Abgebrochen.');
      rawId = credential.rawId;
      const prf = (credential.getClientExtensionResults() as { prf?: PrfOutputs }).prf;
      secret = prfBytes(prf);
      // Beim Anlegen kommt meist nur „enabled“ – dann einmal anmelden. Ohne Angabe (undefined) versuchen wir es auch.
      if (!secret && prf?.enabled !== false) {
        const assertion = (await navigator.credentials.get({
          publicKey: {
            challenge: random(32),
            allowCredentials: [{ type: 'public-key', id: credential.rawId }],
            userVerification: 'required',
            extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
          },
        })) as PublicKeyCredential | null;
        secret = prfBytes((assertion?.getClientExtensionResults() as { prf?: PrfOutputs } | undefined)?.prf);
      }
    } catch (error) {
      passkeyError(error);
    }
    if (!secret) throw new SyncError(NO_PRF);
    const keys = await deriveKeys(secret, 'passkey');
    const remote = await fetchRemote(serverUrl, keys.id);
    if (!(await putRemote(serverUrl, keys.id, await seal(keys, { v: 1, code }), remote?.rev ?? 0))) throw new SyncError(OFFLINE);
    setState({ passkeys: rawId ? rememberPasskey(state.passkeys, rawId) : state.passkeys });
  });
}

/**
 * Löscht das Schloss eines Passkeys (darin liegt nur der Rettungscode): Die Kennung ergibt sich erst aus dem Passkey, deshalb
 * fragt der Browser einmal nach ihm. Je Passkey ein Aufruf.
 */
export function deletePasskeyBackup(serverUrl: Server): Promise<boolean> {
  return run(async () => {
    const salt = await prfSalt();
    let secret: Uint8Array | null = null;
    try {
      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: random(32),
          userVerification: 'required',
          extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
        },
      })) as PublicKeyCredential | null;
      secret = prfBytes((assertion?.getClientExtensionResults() as { prf?: PrfOutputs } | undefined)?.prf);
    } catch (error) {
      passkeyError(error);
    }
    if (!secret) throw new SyncError(NO_PRF);
    await deleteRemote(serverUrl, (await deriveKeys(secret, 'passkey')).id);
  });
}

async function passkeyCode<T>(block: SyncBlock<T>): Promise<{ code: string; rawId: ArrayBuffer | null }> {
  const salt = await prfSalt();
  let secret: Uint8Array | null = null;
  let rawId: ArrayBuffer | null = null;
  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        userVerification: 'required',
        extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential | null;
    secret = prfBytes((assertion?.getClientExtensionResults() as { prf?: PrfOutputs } | undefined)?.prf);
    rawId = assertion?.rawId ?? null;
  } catch (error) {
    passkeyError(error);
  }
  if (!secret) throw new SyncError(NO_PRF);
  const keys = await deriveKeys(secret, 'passkey');
  const remote = await fetchRemote(block.serverUrl, keys.id);
  if (!remote) throw new SyncError('Zu diesem Passkey gibt es keine Sicherung.');
  let code: string | null = null;
  try {
    const value = (await open(keys, remote.data)) as { code?: unknown };
    code = typeof value?.code === 'string' ? parseCode(value.code) : null;
  } catch {
    code = null;
  }
  if (!code) throw new SyncError('Die Sicherung zu diesem Passkey lässt sich nicht öffnen.');
  return { code, rawId };
}

/** Nur den Rettungscode hinter einem Passkey holen, ohne etwas zu verbinden; `null`, wenn es nicht klappt (Meldung im Zustand). */
export async function openPasskey<T>(block: SyncBlock<T>): Promise<string | null> {
  let code: string | null = null;
  await run(async () => void (code = (await passkeyCode(block)).code));
  return code;
}

/** Holt mit einem Passkey den Rettungscode und verbindet dieses Gerät. */
export function connectWithPasskey<T>(block: SyncBlock<T>): Promise<boolean> {
  return run(async () => {
    const { code, rawId } = await passkeyCode(block);
    await syncWith(block, code, true);
    setState({ code, passkeys: rawId ? rememberPasskey([], rawId) : [] });
  });
}
