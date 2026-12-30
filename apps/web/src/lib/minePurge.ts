/*
 * Löscht Konten an den gemeinsamen Abbaubergen und in der öffentlichen gemeinsamen Stadt (#2577). Was der Server nicht bestätigt, etwa ohne Netz, bleibt vorgemerkt und wird beim
 * nächsten Start noch einmal versucht. Eigene Datei ohne die Welt, weil jeder Start der App sie lädt.
 */
import { GAME_SERVER } from './server';
import { MINE_OWNER_PURGE_KEY, MINE_PURGE_KEY, pendingIds, type Storage } from './worksiteStore';

/** Alle gemeinsamen Berge; hier ausgeschrieben, damit der Start der App die Welt nicht lädt. */
export const MINE_IDS: readonly string[] = ['schieferberg', 'kalkberg', 'steinberg', 'erzberg'];

export { MINE_PURGE_KEY };

export async function mineKey(worksite: string, mine: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`abbauberg|${mine}|${worksite}`));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function pending(): string[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(MINE_PURGE_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && /^[a-z]+:[0-9a-f]{64}$/.test(x)) : [];
  } catch {
    return [];
  }
}

function remember(entries: readonly string[]): void {
  try {
    if (entries.length > 0) window.localStorage.setItem(MINE_PURGE_KEY, JSON.stringify([...new Set(entries)]));
    else window.localStorage.removeItem(MINE_PURGE_KEY);
  } catch {
    /* Dieser Browser speichert nichts: Dann bleibt es bei dem einen Versuch. */
  }
}

async function forget(entry: string): Promise<boolean> {
  const [mine, key] = entry.split(':');
  try {
    const { ok } = await fetch(`${GAME_SERVER}/${mine === 'stadt' ? 'stadtwelt/offen' : `abbauberge/${mine}`}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'forget', key }) });
    return ok;
  } catch {
    return false;
  }
}

async function purge(entries: readonly string[]): Promise<void> {
  if (!GAME_SERVER) return;
  await Promise.all(entries.map(async (entry) => {
    if (await forget(entry)) remember(pending().filter((x) => x !== entry));
  }));
}

/** Löscht die Konten eines Werkorts an diesen Bergen; geht auch bei ausgeschaltetem Schalter. */
export async function forgetMines(worksite: string, mines: readonly string[]): Promise<void> {
  const entries = await Promise.all(mines.map(async (mine) => `${mine}:${await mineKey(worksite, mine)}`));
  remember([...pending(), ...entries]);
  await purge(entries);
}

/** Löscht Beutel und Namen dieses Schlüssels in der öffentlichen Stadt. */
export async function forgetCity(key: string): Promise<void> {
  const entries = [`stadt:${key}`];
  remember([...pending(), ...entries]);
  await purge(entries);
}

/** Beim Start: löscht die Konten entfernter Pässe und holt nach, was früher nicht gelang. */
export async function runMinePurge(): Promise<void> {
  try {
    const { localStorage } = window;
    const storage: Storage = { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) };
    const owners = pendingIds(storage, MINE_OWNER_PURGE_KEY);
    for (const owner of owners) {
      const entries = await Promise.all(MINE_IDS.map(async (mine) => `${mine}:${await mineKey(owner, mine)}`));
      remember([...pending(), ...entries]);
    }
    if (owners.length > 0) localStorage.removeItem(MINE_OWNER_PURGE_KEY);
  } catch {
    /* Dieser Browser speichert nichts, dann ist auch nichts vorgemerkt. */
  }
  await purge(pending());
}
