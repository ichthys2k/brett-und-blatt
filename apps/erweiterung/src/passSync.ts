import { compactBrezelbach, mergeBrezelbach, sameBrezelbach, sanitizeBrezelbach, type BrezelbachState } from '@brett-und-blatt/brezelbach';
// Nur die reine Krypto (Web Crypto, ohne React und `window`): läuft so auch im Service Worker der Erweiterung.
import { deriveKeys, open, seal, type VaultKeys } from '../../../packages/ui/src/sync/crypto';

/*
 * Abgleich des Pass-Blocks `brezelbach` aus der Erweiterung (#1027). Gleiche Schlüssel und gleiches Format wie
 * `syncBlockWithKeys` in `packages/ui/src/sync/vault.ts` (dort hängen React und `localStorage` dran), aber nur mit PUT.
 * `test/passSync.test.ts` prüft, dass die Schlüssel mit `deriveBlockKeys` der Web-App übereinstimmen.
 */

/** Name des Blocks, wie ihn die Web-App anmeldet (`apps/web/src/lib/passBlocks.ts`). */
export const BLOCK = 'brezelbach';
/** Größter Block, den der Server annimmt (`SYNC_BLOCK_MAX_BYTES`). */
export const MAX_BYTES = 64 * 1024;

export class PassSyncError extends Error {}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
}

/** Kennung und Schlüssel des Blocks (wie `deriveBlockKeys(passKey, 'brezelbach')`). */
export function blockKeys(passKey: string): Promise<VaultKeys> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(passKey)) throw new PassSyncError('Der Passschlüssel ist ungültig.');
  return deriveKeys(fromBase64Url(passKey), 'code', `brett-und-blatt/pass/${BLOCK}/v1`);
}

interface Remote {
  data: string;
  rev: number;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const OFFLINE = 'Keine Verbindung zum Spieleserver.';

/**
 * Stand, den es beim Server nie gibt: Ein Schreiben damit endet immer im Konflikt (409), und der Server schickt den
 * aktuellen Block mit. So liest die Erweiterung, ohne GET: Chrome schickt bei GET aus der Erweiterung keinen `Origin`,
 * und `/sicherung` nimmt nur eingetragene Herkünfte an (`applyBackupPut` in `packages/online/src/backup.ts`).
 */
export const READ_REV = Number.MAX_SAFE_INTEGER;

/** Schreiben mit Stand `rev`: geschafft (mit neuem Stand), oder der Stand des Servers (Konflikt; `null`, wenn es den Block nicht gibt). */
async function put(doFetch: Fetch, server: string, id: string, data: string, rev: number): Promise<{ ok: true; rev: number } | { ok: false; remote: Remote | null }> {
  let res: Response;
  try {
    res = await doFetch(`${server}/sicherung/${id}`, { method: 'PUT', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, rev }) });
  } catch {
    throw new PassSyncError(OFFLINE);
  }
  const body = (await res.json().catch(() => ({}))) as Partial<Remote>;
  if (res.status === 409) return { ok: false, remote: typeof body.data === 'string' && typeof body.rev === 'number' ? { data: body.data, rev: body.rev } : null };
  if (res.status === 403) throw new PassSyncError('Der Spieleserver lässt die Erweiterung (noch) nicht herein.');
  if (res.status === 410) throw new PassSyncError('Dieser Pass gilt nicht mehr.');
  if (!res.ok) throw new PassSyncError(OFFLINE);
  return { ok: true, rev: typeof body.rev === 'number' ? body.rev : rev + 1 };
}

async function sealState(keys: VaultKeys, state: BrezelbachState): Promise<string> {
  const sealed = await seal(keys, { v: 1, [BLOCK]: compactBrezelbach(state) });
  if (sealed.length > MAX_BYTES) throw new PassSyncError('Der Dorfstand ist für die Sicherung zu groß geworden.');
  return sealed;
}

async function openState(keys: VaultKeys, data: string): Promise<BrezelbachState> {
  try {
    const value = (await open(keys, data)) as Record<string, unknown>;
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
export async function syncVillage(input: { passKey: string; server: string; local: BrezelbachState; rev: number; dirty: boolean; fetch: Fetch }): Promise<{ state: BrezelbachState; rev: number }> {
  const keys = await blockKeys(input.passKey);
  let local = input.local;
  let rev = input.dirty ? input.rev : READ_REV;
  for (let attempt = 0; attempt < 5; attempt++) {
    const tried = await put(input.fetch, input.server, keys.id, await sealState(keys, local), rev);
    if (tried.ok) return { state: local, rev: tried.rev };
    if (!tried.remote) {
      // Den Block gibt es noch nicht: anlegen.
      rev = 0;
      continue;
    }
    const remoteState = await openState(keys, tried.remote.data);
    local = mergeBrezelbach(remoteState, local);
    if (sameBrezelbach(local, remoteState)) return { state: local, rev: tried.remote.rev };
    rev = tried.remote.rev;
  }
  throw new PassSyncError('Andere Geräte schreiben gerade gleichzeitig. Gleich noch einmal.');
}
