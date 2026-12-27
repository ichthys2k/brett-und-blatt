import { deriveKeys, open, seal, type VaultKeys } from './crypto';
import { parsePassKey } from './pass';
import { fetchRemote, putRemote, SyncError, type SyncBlock, SyncDeletedError, deleteRemote } from './vault';

/**
 * Spielerausweis (W-052): macht die geheime Kennung, an der ein Online-Raum seine Mitglieder
 * erkennt, auf andere Geräte übertragbar – ohne Konto und ohne neue Serverdaten außer einem
 * verschlüsselten Block in der vorhandenen Sicherungsablage.
 *
 * - **Spielercode:** vier Emoji aus 16 (wie der Raumcode), ohne Tastatur zu tippen. Darunter liegt verschlüsselt der Ausweis.
 * - **Rettungscode und Passkey:** Der Ausweis ist ein weiterer Block der gemeinsamen Sicherung
 *   (`PLAYER_SALT`), der Passkey kommt damit von selbst mit.
 *
 * Die Kennung selbst bleibt beim Anlegen unverändert, darum laufen begonnene Partien weiter.
 */

export interface PlayerPass {
  token: string;
  name: string;
  avatar: string;
  /** Wann Name oder Bild zuletzt selbst geändert wurden (ms). */
  namedAt?: number;
  /** Spielercode, damit er auch über Rettungscode oder Passkey auf ein neues Gerät kommt. */
  code: string | null;
  /** Turniere, die dieser Spieler kennt; so findet ein neues Gerät sie ohne Link wieder. */
  tournaments?: KnownTournament[];
  /** Aus der Merkliste entfernte Turniere (Löschvermerke), damit der Abgleich sie nicht zurückbringt. */
  removed?: RemovedTournament[];
  /** Passschlüssel des Spielerpasses (#137); aus ihm leiten sich alle weiteren Blöcke ab. */
  passKey?: string;
}

export interface KnownTournament {
  code: string;
  name: string;
  /** Wann das Turnier zuletzt gemerkt wurde (ms); ein jüngerer Eintrag schlägt einen älteren Löschvermerk. */
  at?: number;
}

/** Löschvermerk: Das Turnier wurde zu diesem Zeitpunkt aus der Merkliste entfernt. */
export interface RemovedTournament {
  code: string;
  at: number;
}

const MAX_TOURNAMENTS = 20;
const MAX_REMOVED = 50;
/** Löschvermerke so lange behalten; danach ist das Turnier ohnehin vom Server verschwunden. */
const REMOVED_KEEP_MS = 90 * 24 * 60 * 60 * 1000;

const CODE_PATTERN = /^[2-9A-HJ-NP-Z]{8}$/;

function sanitizeRemoved(value: unknown): RemovedTournament[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is RemovedTournament => typeof item?.code === 'string' && CODE_PATTERN.test(item.code) && typeof item.at === 'number' && Number.isFinite(item.at))
    .slice(0, MAX_REMOVED)
    .map(({ code, at }) => ({ code, at }));
}

/** Vereinigung der Löschvermerke; je Turnier gilt der jüngere. */
export function mergeRemoved(first: RemovedTournament[] = [], second: RemovedTournament[] = [], now = Date.now()): RemovedTournament[] {
  const latest = new Map<string, number>();
  for (const { code, at } of [...first, ...second]) latest.set(code, Math.max(latest.get(code) ?? 0, at));
  return [...latest.entries()]
    .filter(([, at]) => now - at < REMOVED_KEEP_MS)
    .map(([code, at]) => ({ code, at }))
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_REMOVED);
}

/** Gilt der Eintrag noch? Nur wenn er jünger ist als ein Löschvermerk. */
export function survivesRemoval(item: KnownTournament, removed: readonly RemovedTournament[]): boolean {
  const gone = removed.find((r) => r.code === item.code);
  return !gone || (item.at ?? 0) > gone.at;
}

function sanitizeTournaments(value: unknown): KnownTournament[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is KnownTournament => typeof item?.code === 'string' && /^[2-9A-HJ-NP-Z]{8}$/.test(item.code) && typeof item.name === 'string')
    .slice(0, MAX_TOURNAMENTS)
    .map(({ code, name, at }) => ({ code, name: name.slice(0, 40), ...(typeof at === 'number' && Number.isFinite(at) ? { at } : {}) }));
}

/** Vereinigung zweier Listen; bei beiden gilt der Eintrag aus `first`. Sind es zu viele, fallen die ältesten weg. */
function mergeTournaments(first: KnownTournament[] = [], second: KnownTournament[] = [], removed: readonly RemovedTournament[] = []): KnownTournament[] {
  const seen = new Set(first.map((item) => item.code));
  const all = [...first, ...second.filter((item) => !seen.has(item.code))].filter((item) => survivesRemoval(item, removed));
  if (all.length <= MAX_TOURNAMENTS) return all;
  const newest = new Set([...all].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, MAX_TOURNAMENTS));
  return all.filter((item) => newest.has(item));
}

/** Eigenes Salt für das Schloss des Spielercodes, getrennt vom Block der Sicherung. */
const CODE_LOCK_SALT = 'brett-und-blatt/spielercode/v1';

const WORDS = [
  'Abend', 'Adler', 'Affe', 'Ahorn', 'Ameise', 'Ampel', 'Anker', 'Apfel', 'Arche', 'Ast', 'Atlas', 'Auto', 'Bach', 'Backe', 'Ball', 'Banane',
  'Bank', 'Bart', 'Bauer', 'Baum', 'Beere', 'Berg', 'Besen', 'Biber', 'Biene', 'Birne', 'Blatt', 'Blume', 'Bogen', 'Boot', 'Brief', 'Brille',
  'Brot', 'Brunnen', 'Buch', 'Burg', 'Dach', 'Dachs', 'Damm', 'Decke', 'Delfin', 'Dorf', 'Drache', 'Dose', 'Eiche', 'Eimer', 'Eis', 'Elch',
  'Elefant', 'Ente', 'Erbse', 'Erde', 'Esel', 'Eule', 'Fackel', 'Fahne', 'Falke', 'Farn', 'Feder', 'Fee', 'Feld', 'Fenster', 'Fisch', 'Flagge',
  'Flasche', 'Flosse', 'Floh', 'Flut', 'Forelle', 'Frosch', 'Fuchs', 'Gabel', 'Gans', 'Garten', 'Geige', 'Giraffe', 'Glocke', 'Gold', 'Gras', 'Gurke',
  'Hafen', 'Hahn', 'Hamster', 'Hase', 'Haus', 'Hecht', 'Hecke', 'Heft', 'Held', 'Hemd', 'Herz', 'Hirsch', 'Honig', 'Horn', 'Hummel', 'Hund',
  'Hut', 'Igel', 'Insel', 'Jacke', 'Jahr', 'Kaffee', 'Kamel', 'Kamm', 'Kanne', 'Karte', 'Kater', 'Katze', 'Kerze', 'Kirsche', 'Kiste', 'Kiwi',
  'Klee', 'Knopf', 'Koala', 'Koffer', 'Kohl', 'Komet', 'Krabbe', 'Kran', 'Krone', 'Kuchen', 'Kugel', 'Kuh', 'Lachs', 'Lampe', 'Laub', 'Leiter',
  'Licht', 'Linde', 'Lineal', 'Lippe', 'Loch', 'Lupe', 'Luchs', 'Marder', 'Markt', 'Maus', 'Meer', 'Melone', 'Mond', 'Moos', 'Motte', 'Mantel',
  'Mühle', 'Mütze', 'Nadel', 'Nagel', 'Nase', 'Nebel', 'Nest', 'Nuss', 'Oase', 'Ofen', 'Orange', 'Otter', 'Paket', 'Palme', 'Panda', 'Papier',
  'Pferd', 'Pilz', 'Pinsel', 'Pirat', 'Pony', 'Pudel', 'Pumpe', 'Puppe', 'Quelle', 'Rabe', 'Rad', 'Rakete', 'Raupe', 'Regen', 'Reh', 'Reis',
  'Ring', 'Ritter', 'Robbe', 'Rose', 'Rübe', 'Säge', 'Sand', 'Schaf', 'Schal', 'Schiff', 'Schuh', 'Schule', 'See', 'Segel', 'Seife', 'Sessel',
  'Sonne', 'Spatz', 'Spiegel', 'Spinne', 'Stern', 'Stift', 'Storch', 'Strand', 'Stuhl', 'Sturm', 'Suppe', 'Tafel', 'Tanne', 'Tasche', 'Tasse', 'Teich',
  'Teller', 'Tiger', 'Tisch', 'Tomate', 'Tor', 'Traube', 'Trommel', 'Tulpe', 'Turm', 'Uhr', 'Ufer', 'Vase', 'Vogel', 'Vulkan', 'Wal', 'Wald',
  'Wand', 'Wasser', 'Weg', 'Wiese', 'Wind', 'Wolf', 'Wolke', 'Wurm', 'Wurzel', 'Zange', 'Zaun', 'Zebra', 'Zelt', 'Ziege', 'Zimmer', 'Zitrone',
  'Zug', 'Zwerg', 'Zweig', 'Zwiebel', 'Kompass', 'Muschel', 'Laterne', 'Schnee', 'Pfeil', 'Rucksack', 'Salat', 'Kakao', 'Tunnel', 'Brücke', 'Wippe', 'Schaukel',
] as const;

export const PLAYER_WORDS: readonly string[] = WORDS;

/**
 * Die 16 Bilder des Spielercodes (dieselben wie beim Raumcode), je ein einzelnes Zeichen.
 * Vier daraus ergeben 65 536 Codes; weil das wenig ist, begrenzt der Server die Fehlversuche je Absender.
 */
export const PLAYER_EMOJIS = [
  '🐶', '🐱', '🦊', '🐻', '🐸', '🐧', '🦄', '🐢',
  '🍎', '🍌', '🍓', '🍕', '🌈', '⭐', '🚀', '🎈',
] as const;
export const PLAYER_CODE_LENGTH = 4;
/** Frühere Spielercodes bestanden aus vier Wörtern; sie bleiben gültig. */
export const PLAYER_CODE_WORDS = 4;

export function randomPlayerCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(PLAYER_CODE_LENGTH)), (b) => PLAYER_EMOJIS[b % PLAYER_EMOJIS.length]).join('');
}

const WORD_BY_KEY = new Map(WORDS.map((word) => [word.toLowerCase(), word]));
const EMOJI_SET = new Set<string>(PLAYER_EMOJIS);

/** Liest einen eingegebenen Spielercode: vier Emoji (Leerzeichen und Varianten-Zeichen egal) oder ein früherer Wortcode, ein ganzer Link geht auch. */
export function parsePlayerCode(input: string): string | null {
  let text = input.trim();
  const fromLink = /[?&#]ausweis=([^&#\s]+)/i.exec(text);
  if (fromLink) text = decodeURIComponent(fromLink[1]!);
  const emojis = Array.from(text.normalize('NFC').replace(/[\s\u200d\ufe0e\ufe0f-]/g, ''));
  if (emojis.length === PLAYER_CODE_LENGTH && emojis.every((part) => EMOJI_SET.has(part))) return emojis.join('');
  const parts = text.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  if (parts.length !== PLAYER_CODE_WORDS) return null;
  const words = parts.map((part) => WORD_BY_KEY.get(part));
  return words.every(Boolean) ? words.join('-') : null;
}

/** Macht aus fremden Daten einen gültigen Ausweis oder nichts. */
export function sanitizePlayerPass(value: unknown): PlayerPass | null {
  if (!value || typeof value !== 'object') return null;
  const { token, name, avatar, namedAt, code, tournaments, removed: removedRaw, passKey } = value as Record<string, unknown>;
  const key = parsePassKey(passKey);
  const removed = sanitizeRemoved(removedRaw);
  const known = sanitizeTournaments(tournaments).filter((item) => survivesRemoval(item, removed));
  if (typeof token !== 'string' || !/^[\w-]{32,100}$/.test(token)) return null;
  return {
    token,
    name: typeof name === 'string' ? name.slice(0, 40) : '',
    avatar: typeof avatar === 'string' ? avatar.slice(0, 20) : '',
    code: typeof code === 'string' ? parsePlayerCode(code) : null,
    ...withNamedAt(typeof namedAt === 'number' && namedAt > 0 ? namedAt : undefined),
    ...(known.length > 0 ? { tournaments: known } : {}),
    ...(removed.length > 0 ? { removed } : {}),
    ...(key ? { passKey: key } : {}),
  };
}

const withNamedAt = (namedAt: number | undefined) => (namedAt ? { namedAt } : {});
const withTournaments = (tournaments: KnownTournament[]) => (tournaments.length > 0 ? { tournaments } : {});
const withRemoved = (removed: RemovedTournament[]) => (removed.length > 0 ? { removed } : {});
const withPassKey = (passKey: string | undefined) => (passKey ? { passKey } : {});
const sortedRemoved = (pass: PlayerPass) => (pass.removed ?? []).map((r) => `${r.code}:${r.at}`).sort();
const sortedCodes = (pass: PlayerPass) => (pass.tournaments ?? []).map((item) => item.code).sort();

/** Der Ausweis als Block der gemeinsamen Sicherung: Kennung vom Server, der eigene Name bleibt, falls vorhanden. */
export function playerBlock(salt: string, serverUrl: () => string | null, store: { read(): PlayerPass; write(pass: PlayerPass): void }): SyncBlock<PlayerPass> {
  return {
    salt,
    field: 'player',
    serverUrl,
    read: store.read,
    write: store.write,
    sanitize: (value) => sanitizePlayerPass(value) ?? store.read(),
    // Name und Bild: Wer sie zuletzt geändert hat, gilt auf allen Geräten; ohne Zeitpunkt bleibt der eigene.
    merge: (remote, local) => {
      const renamedElsewhere = !!remote.name && (remote.namedAt ?? 0) > (local.namedAt ?? 0);
      const named = renamedElsewhere || !local.name ? remote : local;
      return {
      token: remote.token,
      name: named.name,
      avatar: named.avatar,
      ...withNamedAt(named.namedAt),
      code: remote.code ?? local.code,
      ...withTournaments(mergeTournaments(local.tournaments, remote.tournaments, mergeRemoved(local.removed, remote.removed))),
      ...withRemoved(mergeRemoved(local.removed, remote.removed)),
      // Der Schlüssel, den der Server kennt, gilt: Hat ein zweites Gerät unabhängig einen eigenen erzeugt, übernimmt es den gemeinsamen.
      ...withPassKey(remote.passKey ?? local.passKey),
      };
    },
    same: (a, b) => a.token === b.token && a.name === b.name && a.avatar === b.avatar && a.namedAt === b.namedAt && a.code === b.code && a.passKey === b.passKey && JSON.stringify(sortedCodes(a)) === JSON.stringify(sortedCodes(b)) && JSON.stringify(sortedRemoved(a)) === JSON.stringify(sortedRemoved(b)),
  };
}

/** Das Schloss ohne PIN öffnet nur die Identität, nie den Passschlüssel (er liegt hinter Rettungscode oder PIN). */
function withoutPassKey(pass: PlayerPass): PlayerPass {
  const { passKey: _passKey, ...rest } = pass;
  return rest;
}

/** Löscht das Schloss eines Spielercodes („Pass überall löschen“): nur noch der leere Vermerk bleibt. */
export async function deletePlayerLock(serverUrl: () => string | null, code: string): Promise<void> {
  await deleteRemote(serverUrl, (await lockKeys(code)).id);
}

function lockKeys(code: string): Promise<VaultKeys> {
  return deriveKeys(new TextEncoder().encode(code), 'code', CODE_LOCK_SALT);
}

/** Legt unter einem frischen Spielercode ein Schloss an und liefert den Code. */
export async function createPlayerLock(serverUrl: () => string | null, pass: PlayerPass): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomPlayerCode();
    const keys = await lockKeys(code);
    // Kein Nachsehen vorher (jedes „gibt es nicht“ zählt beim Server als Fehlversuch): Schreiben mit Stand 0 scheitert mit 409, wenn der Code vergeben ist.
    try {
      if (await putRemote(serverUrl, keys.id, await seal(keys, { v: 1, player: withoutPassKey({ ...pass, code }) }), 0)) return code;
    } catch (error) {
      // Ein gelöschter Pass hält seinen Code besetzt: den nächsten nehmen.
      if (!(error instanceof SyncDeletedError)) throw error;
    }
  }
  throw new SyncError('Kein freier Code gefunden. Noch einmal versuchen.');
}

async function replaceLock(serverUrl: () => string | null, code: string, content: unknown): Promise<void> {
  const keys = await lockKeys(code);
  for (let attempt = 0; attempt < 3; attempt++) {
    const remote = await fetchRemote(serverUrl, keys.id);
    if (await putRemote(serverUrl, keys.id, await seal(keys, content), remote?.rev ?? 0)) return;
  }
  throw new SyncError('Andere Geräte schreiben gerade gleichzeitig. Gleich noch einmal versuchen.');
}

/** Schreibt Name und Bild in das vorhandene Schloss, damit ein neues Gerät sie mitbekommt. */
export function updatePlayerLock(serverUrl: () => string | null, code: string, pass: PlayerPass): Promise<void> {
  return replaceLock(serverUrl, code, { v: 1, player: withoutPassKey({ ...pass, code }) });
}

/** Macht einen Spielercode ungültig: Das Schloss bleibt, enthält aber keinen Ausweis mehr. */
export function revokePlayerLock(serverUrl: () => string | null, code: string): Promise<void> {
  return replaceLock(serverUrl, code, { v: 1, revoked: true });
}

/** Öffnet das Schloss eines Spielercodes. */
export async function openPlayerLock(serverUrl: () => string | null, code: string): Promise<PlayerPass> {
  const keys = await lockKeys(code);
  const remote = await fetchRemote(serverUrl, keys.id);
  if (!remote) throw new SyncError('Zu diesem Spielercode gibt es keinen Ausweis. Bitte genau abschreiben.');
  let value: { player?: unknown; revoked?: unknown };
  try {
    value = (await open(keys, remote.data)) as typeof value;
  } catch {
    throw new SyncError('Der Ausweis lässt sich mit diesem Code nicht öffnen.');
  }
  if (value?.revoked) throw new SyncError('Dieser Spielercode wurde durch einen neuen ersetzt.');
  const pass = sanitizePlayerPass(value?.player);
  if (!pass) throw new SyncError('Der Ausweis lässt sich mit diesem Code nicht öffnen.');
  return withoutPassKey({ ...pass, code });
}
