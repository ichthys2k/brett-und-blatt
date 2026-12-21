import { compactBrezelbach, mergeBrezelbach, sameBrezelbach, sanitizeBrezelbach, type BrezelbachState } from '@brett-und-blatt/brezelbach';

/*
 * Abgleich des Pass-Blocks `brezelbach` aus der Erweiterung (#1027) und dem Plasma-Widget (#1028). Gleiche Schlüssel und gleiches Format wie
 * `syncBlockWithKeys` in `packages/ui/src/sync/vault.ts` (dort hängen React und `localStorage` dran), aber nur mit PUT.
 * `test/passSync.test.ts` prüft, dass die Schlüssel mit `deriveBlockKeys` der Web-App übereinstimmen.
 *
 * Bewusst ohne Web Crypto, `fetch`, `TextEncoder` und `atob`: Die Verschlüsselung kommt als `BlockCrypto` herein (Erweiterung:
 * `webCrypto.ts`, Widget: `apps/plasma/src/nobleCrypto.ts`), das Netz als `Fetch`. So läuft dieselbe Datei auch in der
 * JavaScript-Umgebung von QML.
 */

/** Name des Blocks, wie ihn die Web-App anmeldet (`apps/web/src/lib/passBlocks.ts`). */
export const BLOCK = 'brezelbach';
/** Größter Block, den der Server annimmt (`SYNC_BLOCK_MAX_BYTES`). */
export const MAX_BYTES = 64 * 1024;

export class PassSyncError extends Error {}

/** Salt des Blocks, wie `deriveBlockKeys(passKey, 'mutschelbach')` es nutzt. */
export const BLOCK_SALT = `brett-und-blatt/pass/${BLOCK}/v1`;

/** Prüft den Passschlüssel (43 Zeichen Base64url = 32 Byte). */
export function checkPassKey(passKey: string): void {
  if (!/^[A-Za-z0-9_-]{43}$/.test(passKey)) throw new PassSyncError('Der Passschlüssel ist ungültig.');
}

/** Kennung beim Server (32 Hex-Zeichen) und was die Verschlüsselung sonst braucht. */
export interface BlockKeys {
  id: string;
}

/** Verschlüsselung des Blocks: gleiche Schlüssel und gleiches Format wie `packages/ui/src/sync/crypto.ts`. */
export interface BlockCrypto<K extends BlockKeys = BlockKeys> {
  /** Kennung und Schlüssel aus dem Passschlüssel (HKDF mit `BLOCK_SALT`, Zweck `code`). */
  keys(passKey: string): Promise<K>;
  seal(keys: K, value: unknown): Promise<string>;
  open(keys: K, data: string): Promise<unknown>;
}

interface Remote {
  data: string;
  rev: number;
}

/** Das Nötigste von `fetch`: im Browser `fetch` selbst, im Widget ein Nachbau über `XMLHttpRequest`. */
export interface MiniResponse {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
}
export type Fetch = (input: string, init: { method: 'PUT'; cache?: 'no-store'; headers: Record<string, string>; body: string }) => Promise<MiniResponse>;

const OFFLINE = 'Keine Verbindung zum Spieleserver.';

/**
 * Stand, den es beim Server nie gibt: Ein Schreiben damit endet immer im Konflikt (409), und der Server schickt den
 * aktuellen Block mit. So liest die Erweiterung, ohne GET: Chrome schickt bei GET aus der Erweiterung keinen `Origin`,
 * und `/sicherung` nimmt nur eingetragene Herkünfte an (`applyBackupPut` in `packages/online/src/backup.ts`).
 */
export const READ_REV = Number.MAX_SAFE_INTEGER;

/** Schreiben mit Stand `rev`: geschafft (mit neuem Stand), oder der Stand des Servers (Konflikt; `null`, wenn es den Block nicht gibt). */
async function put(doFetch: Fetch, server: string, id: string, data: string, rev: number): Promise<{ ok: true; rev: number } | { ok: false; remote: Remote | null }> {
  let res: MiniResponse;
  try {
    res = await doFetch(`${server}/sicherung/${id}`, { method: 'PUT', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, rev }) });
  } catch {
    throw new PassSyncError(OFFLINE);
  }
  const body = (await res.json().catch(() => ({}))) as Partial<Remote>;
  if (res.status === 409) return { ok: false, remote: typeof body.data === 'string' && typeof body.rev === 'number' ? { data: body.data, rev: body.rev } : null };
  if (res.status === 403) throw new PassSyncError('Der Spieleserver lässt dieses Gerät (noch) nicht herein.');
  if (res.status === 410) throw new PassSyncError('Dieser Pass gilt nicht mehr.');
  if (!res.ok) throw new PassSyncError(OFFLINE);
  return { ok: true, rev: typeof body.rev === 'number' ? body.rev : rev + 1 };
}

async function sealState<K extends BlockKeys>(crypto: BlockCrypto<K>, keys: K, state: BrezelbachState): Promise<string> {
  const sealed = await crypto.seal(keys, { v: 1, [BLOCK]: compactBrezelbach(state) });
  if (sealed.length > MAX_BYTES) throw new PassSyncError('Der Dorfstand ist für die Sicherung zu groß geworden.');
  return sealed;
}

async function openState<K extends BlockKeys>(crypto: BlockCrypto<K>, keys: K, data: string): Promise<BrezelbachState> {
  try {
    const value = (await crypto.open(keys, data)) as Record<string, unknown>;
    return sanitizeBrezelbach(value?.[BLOCK]);
  } catch {
    throw new PassSyncError('Der Dorfstand lässt sich mit diesem Pass nicht öffnen.');
  }
}

/**
 * Gleicht den Dorfstand ab: holen, mit dem Stand der Erweiterung zusammenführen, nur bei Neuem zurückschreiben.
 * `rev`: zuletzt bekannter Stand des Blocks (0, wenn unbekannt). `dirty`: Die Erweiterung hat seitdem gebacken; dann
 * schreibt sie gleich mit `rev` (klappt, wenn niemand dazwischen geschrieben hat), sonst liest sie nur (`READ_REV`).
 * Liest nie per GET – ein Lesen ins Leere zählte beim Server zudem als Fehlversuch (#749).
 */
export async function syncVillage<K extends BlockKeys>(input: { passKey: string; server: string; local: BrezelbachState; rev: number; dirty: boolean; fetch: Fetch; crypto: BlockCrypto<K> }): Promise<{ state: BrezelbachState; rev: number }> {
  checkPassKey(input.passKey);
  const keys = await input.crypto.keys(input.passKey);
  let local = input.local;
  let rev = input.dirty ? input.rev : READ_REV;
  for (let attempt = 0; attempt < 5; attempt++) {
    const tried = await put(input.fetch, input.server, keys.id, await sealState(input.crypto, keys, local), rev);
    if (tried.ok) return { state: local, rev: tried.rev };
    if (!tried.remote) {
      // Den Block gibt es noch nicht: anlegen.
      rev = 0;
      continue;
    }
    const remoteState = await openState(input.crypto, keys, tried.remote.data);
    local = mergeBrezelbach(remoteState, local);
    if (sameBrezelbach(local, remoteState)) return { state: local, rev: tried.remote.rev };
    rev = tried.remote.rev;
  }
  throw new PassSyncError('Andere Geräte schreiben gerade gleichzeitig. Gleich noch einmal.');
}
