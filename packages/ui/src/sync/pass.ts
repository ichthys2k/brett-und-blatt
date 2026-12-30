import { deriveKeys, deriveRawKeys, importRawKeys, type VaultKeys } from './crypto';
import type { BlockParts } from './parts';
import { SyncDeletedError, SyncError, SyncTooLargeError, syncBlockWithKeys, type SyncBlock } from './vault';

/**
 * Spielerpass (Vorhaben #135, Schritt #137): ein zufälliger **Passschlüssel** hinter dem Ausweis.
 *
 * Aus ihm leitet HKDF für jeden Block des Passes (`einstellungen`, `partiebuch`, `chronik`, `album`, …) eine eigene
 * Kennung und einen eigenen Schlüssel ab. Wer den Passschlüssel hat, öffnet alle Blöcke; der Server sieht nur
 * verschlüsselte Daten. Der Passschlüssel selbst liegt im Ausweis (`PlayerPass.passKey`), den Rettungscode,
 * Spielercode und Passkey öffnen – später zusätzlich hinter PIN oder Passwort (#138).
 *
 * Blöcke melden sich mit `registerPassBlock` an, statt in einer festen Liste zu stehen. Die älteren Blöcke
 * (Narrenhof, Drachenspiel, Ausweis) leiten ihre Schlüssel weiter aus dem Rettungscode ab und bleiben unverändert.
 */

const KEY_BYTES = 32;
const KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const NAME_PATTERN = /^[a-z][a-z0-9-]{1,30}$/;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
}

/** Neuer Passschlüssel: 256 Bit Zufall als 43 Zeichen Base64url. */
export function randomPassKey(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
}

/** Gültiger Passschlüssel oder null. */
export function parsePassKey(value: unknown): string | null {
  return typeof value === 'string' && KEY_PATTERN.test(value) ? value : null;
}

/** Salt eines Blocks: trennt die Blöcke eines Passes voneinander. */
export function passBlockSalt(name: string): string {
  return `brett-und-blatt/pass/${name}/v1`;
}

/** Kennung (beim Server) und Schlüssel (im Browser) eines Blocks aus dem Passschlüssel. */
export function deriveBlockKeys(passKey: string, name: string): Promise<VaultKeys> {
  const key = parsePassKey(passKey);
  if (!key) throw new SyncError('Der Passschlüssel ist ungültig.');
  return deriveKeys(fromBase64Url(key), 'code', passBlockSalt(name));
}

/**
 * Die Blöcke, die die Anmeldung mit Spielname und vier Bildern öffnet: alles zum Spielen. Bewusst nicht dabei sind die
 * Klassenausweise und der Klassenschlüssel der Leitung, eigene KI-Schlüssel, geteilte Pakete und Unterrichtsmaterial.
 * Ein neuer Block gehört nur hierher, wenn ein Kind ihn zum Spielen braucht.
 */
export const PLAY_BLOCK_NAMES: readonly string[] = [
  'album', 'aufbau-gruppen', 'bibliothek', 'brezelbach', 'chronik', 'drachenei', 'drachenspiel', 'einstellungen', 'freunde', 'freundeswelten',
  'geschichten', 'gruppenliste', 'hof', 'inventar', 'klassenliste', 'klassenpakete', 'lernen', 'lob', 'narrenhof', 'partiebuch',
  'pferd', 'pokale', 'quests', 'stickerbuch', 'tafelrunde-rang', 'vr-partien', 'welten', 'welten-geteilt',
];

/** So viele Teile eines großen Blocks (`bibliothek`, `lernen`) reisen mit. */
export const PLAY_PARTS = 32;

/** Die Schlüssel einzelner Blöcke, je Name Kennung und Schlüssel – ohne den Passschlüssel. */
export type BlockKeyring = Record<string, { id: string; raw: string }>;

/** Leitet die Schlüssel der Spiel-Blöcke aus dem Passschlüssel ab. */
export async function playKeyring(passKey: string): Promise<BlockKeyring> {
  const key = parsePassKey(passKey);
  if (!key) throw new SyncError('Der Passschlüssel ist ungültig.');
  const names = [...PLAY_BLOCK_NAMES];
  for (const name of PART_PASS_BLOCK_NAMES) if (PLAY_BLOCK_NAMES.includes(name)) for (let i = 0; i < PLAY_PARTS; i++) names.push(passPartName(name, i));
  const ring: BlockKeyring = {};
  for (const name of names) ring[name] = await deriveRawKeys(fromBase64Url(key), passBlockSalt(name));
  return ring;
}

/** Nimmt aus fremden Daten nur gültige Einträge für Spiel-Blöcke; leer: null. */
export function sanitizeKeyring(value: unknown): BlockKeyring | null {
  if (!value || typeof value !== 'object') return null;
  const ring: BlockKeyring = {};
  for (const [name, entry] of Object.entries(value as Record<string, unknown>)) {
    const { id, raw } = (entry ?? {}) as Record<string, unknown>;
    const base = name.replace(/-teil-\d+$/, '');
    if (PLAY_BLOCK_NAMES.includes(base) && typeof id === 'string' && /^[0-9a-f]{32}$/.test(id) && typeof raw === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(raw)) ring[name] = { id, raw };
  }
  return Object.keys(ring).length > 0 ? ring : null;
}

/** Woher die Schlüssel kommen: aus dem Passschlüssel (ganzer Pass) oder aus einem Bund einzelner Blöcke. */
export type PassKeySource = string | BlockKeyring;

function blockKeys(source: PassKeySource, name: string): Promise<VaultKeys> {
  if (typeof source === 'string') return deriveBlockKeys(source, name);
  const entry = source[name];
  if (!entry) return Promise.reject(new SyncError('Dafür braucht es die Rettungskarte.'));
  return importRawKeys(entry);
}

/** Was ein Block des Passes beisteuert; Kennung und Schlüssel ergeben sich aus dem Namen. */
export interface PassBlock<T> extends Omit<SyncBlock<T>, 'salt' | 'field' | 'serverUrl' | 'parts'> {
  /** Kleinbuchstaben, Ziffern und Bindestrich, z. B. `einstellungen`. */
  name: string;
  /** Darf der Block über die Grenze des Servers hinauswachsen? Dann sagt er, wie er sich in Einträge zerlegen lässt (`parts.ts`). */
  parts?: BlockParts<T>;
}

/** Name eines Teilblocks, aus dem sich seine Kennung ableitet. */
export const passPartName = (name: string, index: number): string => `${name}-teil-${index}`;

/**
 * Alle Blöcke, die es in der App gibt. Spiele melden ihren Block erst beim Laden an; beim Löschen des Passes müssen aber auch
 * die nicht geladenen getroffen werden, dazu das frühere `aufbau-gruppen`. `tests/pass-bloecke.test.ts` prüft, dass keiner fehlt.
 */
export const ALL_PASS_BLOCK_NAMES: readonly string[] = [
  'album', 'arbeitsblaetter', 'aufbau-gruppen', 'bibliothek', 'brezelbach', 'chronik', 'drachenei', 'drachenspiel', 'einstellungen', 'freunde', 'freundeswelten',
  'geschichten', 'gruppenliste', 'hof', 'inventar', 'ki', 'klassen', 'klassenliste', 'klassenpakete', 'klassenschluessel', 'lernen',
  'lob', 'narrenhof', 'paketarchive', 'paketteilen', 'partiebuch', 'pferd', 'pokale', 'quests', 'stickerbuch', 'stunden', 'tafelrunde-rang', 'vr-partien',
  'welten', 'welten-geteilt',
];

/** Blöcke, die in Teile wachsen dürfen (`PassBlock.parts`): Beim Löschen des Passes gehören ihre Teile dazu. Geprüft wie oben. */
export const PART_PASS_BLOCK_NAMES: readonly string[] = ['bibliothek', 'lernen'];

const registry = new Map<string, PassBlock<never>>();

/** Meldet einen Block an. Ein zweites Anmelden desselben Namens ersetzt das erste (nützlich bei Neuladen im Entwicklungsmodus). */
export function registerPassBlock<T>(block: PassBlock<T>): void {
  if (!NAME_PATTERN.test(block.name)) throw new Error(`Ungültiger Blockname: ${block.name}`);
  registry.set(block.name, block as unknown as PassBlock<never>);
  syncHandler();
}

let syncHandler: () => void = () => undefined;

/** Die Web-App sagt, was bei einer Abgleich-Bitte geschieht (`passSyncSoon`). Spiele kennen die Web-App nicht und rufen nur `requestPassSync`. */
export function onPassSyncRequest(handler: () => void): void {
  syncHandler = handler;
}

/** Bittet um einen Abgleich der Pass-Blöcke in Kürze (mehrere Bitten ergeben einen Abgleich). */
export function requestPassSync(): void {
  syncHandler();
}

export function passBlockNames(): string[] {
  return [...registry.keys()];
}

export interface PassSyncResult {
  synced: string[];
  /** Blockname → Meldung. Ein fehlerhafter Block hält die anderen nicht auf. */
  failed: Record<string, string>;
  /** Blöcke aus `failed`, die für die Sicherung zu groß sind: Sie bleiben ungesichert, bis sie kleiner werden – ein neuer Versuch hilft nicht. */
  tooLarge: string[];
  /** Der Pass wurde überall gelöscht: Der Abgleich brach ab, nichts weiter wird hochgeladen. */
  deleted?: boolean;
  /** Der Abgleich endete vorzeitig, weil der Pass nicht mehr galt (`stillValid`); die übrigen Blöcke sind unberührt. */
  aborted: boolean;
}

export interface PassSyncOptions {
  /**
   * Gilt der Pass noch, für den der Abgleich begann? Wechselt die Person währenddessen den Pass (auch in einem anderen
   * Reiter), liegen unter den gewohnten Schlüsseln die Daten eines anderen Passes: Dann wird nichts mehr gelesen,
   * geschrieben oder hochgeladen.
   */
  stillValid?: () => boolean;
}

/** Der Pass hat während des Abgleichs gewechselt. */
class PassChangedError extends SyncError {
  constructor() {
    super('Der Pass wurde gewechselt.');
  }
}

async function syncOne<T>(block: PassBlock<T>, source: PassKeySource, serverUrl: () => string | null, stillValid: () => boolean): Promise<void> {
  const keys = await blockKeys(source, block.name);
  const check = () => {
    if (!stillValid()) throw new PassChangedError();
  };
  const guarded: PassBlock<T> = {
    ...block,
    read: () => (check(), block.read()),
    write: (value) => (check(), block.write(value)),
    // Zwischen dem Zusammenführen und dem Hochladen liegt nur noch das Verschlüsseln: `same` läuft direkt davor.
    same: (a, b) => (check(), block.same(a, b)),
  };
  const parts = block.parts ? { ...block.parts, keys: (index: number) => (check(), blockKeys(source, passPartName(block.name, index))) } : undefined;
  await syncBlockWithKeys({ ...guarded, salt: passBlockSalt(block.name), field: block.name, serverUrl, parts }, keys, false);
}

/** Gleicht alle angemeldeten Blöcke ab (nacheinander, der Server soll nicht überrannt werden). */
export async function syncPassBlocks(source: PassKeySource, serverUrl: () => string | null, options: PassSyncOptions = {}): Promise<PassSyncResult> {
  const result: PassSyncResult = { synced: [], failed: {}, tooLarge: [], aborted: false };
  const stillValid = options.stillValid ?? (() => true);
  for (const [name, block] of registry) {
    if (!stillValid()) {
      result.aborted = true;
      break;
    }
    try {
      // Mit einem Schlüsselbund bleiben die übrigen Blöcke unberührt; sie zu öffnen braucht die Rettungskarte.
      if (typeof source !== 'string' && !source[name]) continue;
      await syncOne(block, source, serverUrl, stillValid);
      result.synced.push(name);
    } catch (error) {
      if (error instanceof PassChangedError) {
        result.aborted = true;
        break;
      }
      result.failed[name] = error instanceof SyncError ? error.message : 'Das hat nicht geklappt.';
      if (error instanceof SyncDeletedError) {
        result.deleted = true;
        break;
      }
      if (error instanceof SyncTooLargeError) result.tooLarge.push(name);
    }
  }
  return result;
}

/**
 * Fügt einem Block eines fremden Passes etwas hinzu, ohne ihn auf dieses Gerät zu legen (#816): etwa eine Klasse in die
 * Klassenliste einer Person, deren Rettungskarte die Leitung gescannt hat. Zusammengeführt wird mit `merge` des Blocks,
 * sodass nichts verloren geht; das Gerät der Person übernimmt den Eintrag beim nächsten Abgleich.
 */
export async function addToPassBlock<T>(passKey: string, block: Omit<PassBlock<T>, 'read' | 'write'> & { value: T }, serverUrl: () => string | null): Promise<void> {
  let current = block.value;
  const keys = await deriveBlockKeys(passKey, block.name);
  await syncBlockWithKeys(
    { sanitize: block.sanitize, merge: block.merge, same: block.same, read: () => current, write: (value: T) => void (current = value), salt: passBlockSalt(block.name), field: block.name, serverUrl },
    keys,
    false,
  );
}
