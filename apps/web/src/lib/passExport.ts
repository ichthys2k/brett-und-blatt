import type { ClassView, OrgView } from '@brett-und-blatt/online';
import { TERRAIN_BOOK_KEY } from '@brett-und-blatt/hud/light';
import { currentSyncCode, formatCode } from '@brett-und-blatt/ui/sync';
import { MEDIA_BOOK_KEY } from '../../../../packages/games/grosser-preis/src/mediaStore';
import { listPacksLight, loadMedia } from './ankiStore';
import { classAct, loadClasses } from './classes';
import { downloadFile, safeFileName } from './download';
import { activeFriends } from './friendsCore';
import { loadFriends, readNotes } from './friends';
import { loadMailboxLink } from './mailbox';
import { isOfflineCode } from './offlineTournament';
import { loadMyOrgRequests, loadOrgs, orgAct } from './orgServer';
import { fetchPack, sharedPackIds, currentPackLink } from './packShare';
import { listArchiveShares } from './archiveShare';
import { currentShareLink, fetchShare } from './passShare';
import { passBook, SCOPED_KEYS, SCOPED_PREFIXES } from './passes';
import { buildExport, type ServerSection } from './passExportCore';
import { currentPassInfo } from './playerPass';
import { fetchPublicFile, ownPublicPacksFromServer } from './publicLibrary';
import { fetchSeries, knownSeries } from './seriesServer';
import { GAME_SERVER } from './server';
import { storage } from './storage';
import { publicRank } from './tafelRankServer';
import { fetchTournamentView } from './tournament';
import { SHARED_SITE, type GroupView } from '@brett-und-blatt/werkort/group';
import { groupAction, loadGroups } from './workGroups';
import { WORKSITE_DB, WORKSITE_KEY, WORKSITE_STORE } from './worksiteStore';
import { listWorldSlotsOf, worldSlotRequest } from './worldSlots';
import { fetchSharedWorksheet, sharedSheetIds, sharedSheetKey } from './worksheetShare';

/*
 * „Meine Daten herunterladen“ (#2574): sammelt, was zum aktiven Pass auf diesem Gerät liegt, und was das Gerät mit seinen
 * Schlüsseln vom Server holen darf, und packt alles in ein ZIP (fflate, wird erst dabei geladen). Was hinein darf, entscheidet
 * `passExportCore.ts`.
 */

/** Alle Einträge des aktiven Passes im Gerätespeicher. */
function passEntries(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i)!;
    if ((SCOPED_KEYS as readonly string[]).includes(key) || SCOPED_PREFIXES.some((prefix) => key.startsWith(prefix))) out[key] = window.localStorage.getItem(key) ?? '';
  }
  return out;
}

const bookId = (key: string): string | null => {
  try {
    const id = (JSON.parse(window.localStorage.getItem(key) ?? 'null') as { id?: unknown } | null)?.id;
    return typeof id === 'string' && id !== '' ? id : null;
  } catch {
    return null;
  }
};

/** Alles aus einer IndexedDB-Ablage im Bereich eines Buchs; ohne Datenbank leer (sie wird dabei nicht angelegt). */
async function readBook<T>(db: string, store: string, range: IDBKeyRange): Promise<T[]> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return [];
  if (!(await indexedDB.databases()).some((d) => d.name === db)) return [];
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(db);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const handle = open.result;
      try {
        const request = handle.transaction(store).objectStore(store).getAll(range);
        request.onsuccess = () => resolve(request.result as T[]);
        request.onerror = () => reject(request.error);
        request.transaction!.oncomplete = () => handle.close();
      } catch (error) {
        handle.close();
        reject(error);
      }
    };
  });
}

async function localFiles(): Promise<{ media: unknown[]; map: unknown; worksite: unknown }> {
  const media: unknown[] = [];
  let map: unknown = null;
  let worksite: unknown = null;
  try {
    const prize = bookId(MEDIA_BOOK_KEY);
    if (prize) {
      const records = await readBook<{ id: string; kind: string; at: number; blob: Blob }>('brett-und-blatt-preis-medien', 'dateien', IDBKeyRange.bound([prize], [prize, []]));
      for (const r of records) media.push({ wofuer: 'Der große Preis', kennung: r.id, art: r.kind, bytes: r.blob.size, am: r.at });
    }
    const terrain = bookId(TERRAIN_BOOK_KEY);
    if (terrain) {
      const range = IDBKeyRange.bound([`${terrain}|`], [`${terrain}|\uffff`]);
      const tiles = await readBook<{ world: string }>('brett-und-blatt-karte', 'kacheln', range);
      const caves = await readBook<{ world: string }>('brett-und-blatt-karte-hoehlen', 'abschnitte', range);
      map = { erkundeteKacheln: tiles.length, hoehlenabschnitte: caves.length, welten: [...new Set([...tiles, ...caves].map((t) => t.world.slice(terrain.length + 1)))] };
    }
    const site = bookId(WORKSITE_KEY);
    if (site) {
      const entries = await readBook<string>(WORKSITE_DB, WORKSITE_STORE, IDBKeyRange.bound([site], [site, []]));
      if (entries.length > 0) worksite = { eintraege: entries.length, zeichen: entries.reduce((sum, text) => sum + text.length, 0) };
    }
  } catch {
    media.push({ hinweis: 'Ein Teil der Dateien ließ sich nicht lesen.' });
  }
  return { media, map, worksite };
}

async function learnPacks(media: unknown[]): Promise<unknown[]> {
  try {
    const packs = await listPacksLight();
    for (const id of ['meine', ...packs.map((p) => p.id)])
      for (const [name, bytes] of await loadMedia(id)) media.push({ wofuer: 'Lernkarten', paket: id, name, bytes: bytes.byteLength });
    return packs;
  } catch {
    return [{ hinweis: 'Die Lernkarten-Pakete ließen sich nicht lesen.' }];
  }
}

const ownClass = (view: ClassView) => ({ code: view.code, name: view.name, leitung: view.lead, wartet: view.waiting, mitglieder: view.members.length, ich: view.members.find((m) => m.id === view.me) ?? null });
const ownOrg = (view: OrgView) => ({ code: view.code, name: view.name, art: view.kind, rollen: view.me?.roles ?? [], ich: view.members.find((m) => m.id === view.me?.id) ?? null });

async function serverSections(files: Record<string, Uint8Array>): Promise<ServerSection[]> {
  if (!GAME_SERVER) return [];
  const sections: ServerSection[] = [];
  const add = async (id: string, title: string, load: () => Promise<unknown>) => {
    try {
      sections.push({ id, title, data: await load() });
    } catch (error) {
      sections.push({ id, title, error: error instanceof Error && error.message ? error.message : 'nicht erreichbar' });
    }
  };
  const profile = storage.loadProfile() ?? { name: 'Gast', avatar: '🙂' };

  await add('klassen', 'Klassen (nur die eigenen Angaben)', () =>
    Promise.all(
      loadClasses().map(async (item) => {
        const reply = await classAct(item.code, 'view');
        return reply.ok ? ownClass(reply.view) : { code: item.code, name: item.name, fehlt: reply.error };
      }),
    ),
  );
  await add('gruppen', 'Schulen und Vereine (nur die eigenen Angaben)', () =>
    Promise.all(
      loadOrgs().map(async (item) => {
        const reply = await orgAct(item.code, 'view');
        return reply.ok ? ownOrg(reply.view) : { code: item.code, name: item.name, fehlt: reply.error };
      }),
    ),
  );
  await add('antraege', 'Anträge auf Gruppen', () => loadMyOrgRequests());
  await add('briefkasten', 'Briefkasten von zu Hause', async () => {
    const link = loadMailboxLink();
    if (!link) return null;
    const response = await fetch(`${GAME_SERVER}/briefkasten/${link.id}/lesen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const stand = (await response.json().catch(() => null)) as unknown;
    return { verbundenSeit: link.since, stand };
  });
  await add('freunde', 'Freunde', async () => {
    const notes = await readNotes();
    return activeFriends(loadFriends()).map((f) => ({ name: f.name, bild: f.avatar, seit: f.since, zettelVorhanden: notes.has(f.id) }));
  });
  await add('turniere', 'Turniere (nur die eigenen Angaben)', () =>
    Promise.all(
      storage
        .loadTournaments()
        .filter((t) => !isOfflineCode(t.code))
        .map(async (item) => {
          const view = await fetchTournamentView(item.code, profile);
          if (!view) return { code: item.code, name: item.name, fehlt: 'nicht erreichbar oder gelöscht' };
          const me = view.players.find((p) => p.id === view.you);
          return { code: item.code, name: view.settings.name, stand: view.phase, leitung: view.isLeader, ich: me ? { name: me.name, bild: me.avatar } : null };
        }),
    ),
  );
  await add('serien', 'Serien', () =>
    Promise.all(
      knownSeries().map(async (item) => {
        const view = await fetchSeries(item.code);
        return { code: item.code, name: item.name, leitung: view && view !== 'failed' ? view.isLeader : null };
      }),
    ),
  );
  await add('geteilt', 'Geteilte Links (Inhalt)', async () => {
    const share = currentShareLink();
    const key = share ? new URLSearchParams(share.slice(share.indexOf('?'))).get('k') : null;
    const packs = [];
    for (const id of sharedPackIds()) {
      const link = currentPackLink(id);
      const content = link ? await fetchPack(new URLSearchParams(link.slice(link.indexOf('?'))).get('k') ?? '') : 'missing';
      packs.push(typeof content === 'string' ? { kennung: id, fehlt: true } : { name: content.name, zeilen: content.rows });
    }
    const sheets = [];
    for (const id of sharedSheetIds()) {
      const content = await fetchSharedWorksheet(sharedSheetKey(id) ?? '');
      sheets.push(typeof content === 'string' ? { kennung: id, fehlt: true } : content);
    }
    return { pass: key ? await fetchShare(key) : null, pakete: packs, ankiPakete: Object.values(listArchiveShares()).map((a) => ({ name: a.name, notizen: a.notes, karten: a.cards, am: a.at })), blaetter: sheets };
  });
  await add('aufbau-gruppen', 'Gruppen im Aufbauspiel (nur der eigene Teil)', () =>
    Promise.all(
      Object.entries(loadGroups())
        .filter(([, entry]) => !entry.gone)
        .map(async ([id, { you }]) => {
          const group = (await groupAction(id, 'view'))?.value.group as GroupView | undefined;
          const site = await groupAction(id, 'siteLoad', { site: you, catchUp: false });
          const shared = await groupAction(id, 'siteLoad', { site: SHARED_SITE });
          const beutel = (shared?.ok && (shared.value.entries as Record<string, string>)[`person:${you}`]) || null;
          return { name: group?.members.find((m) => m.id === you)?.name ?? null, leitung: group?.lead === you, beutel, werkort: site?.ok ? site.value.entries : null };
        }),
    ),
  );
  await add('welten', 'Gespeicherte Welten', async () => {
    const found = await listWorldSlotsOf({ kind: 'pass' });
    if ('error' in found) throw new Error(found.error);
    return Promise.all(
      found.slots.map(async (slot) => {
        const reply = await worldSlotRequest({ kind: 'pass' }, { action: 'worldLoad', slot: slot.slot, maxGen: 3 });
        return { platz: slot, inhalt: reply?.ok ? reply.value : null };
      }),
    );
  });
  await add('bibliothek', 'Eigene Einträge in der öffentlichen Bibliothek', async () => {
    const own = await ownPublicPacksFromServer();
    for (const pack of own)
      if (pack.status === 'public') {
        const bytes = await fetchPublicFile(pack.id).catch(() => null);
        if (bytes) files[`bibliothek/${safeFileName(pack.name)}-${pack.id}.apkg`] = bytes;
      }
    return own;
  });
  await add('rangliste', 'Öffentliche Rangliste (nur der eigene Eintrag)', async () => (await publicRank('board'))?.filter((row) => row.mine) ?? []);
  return sections;
}

/** Baut das ZIP und lädt es herunter. */
export async function downloadPassData(): Promise<void> {
  const binary: Record<string, Uint8Array> = {};
  const local = await localFiles();
  const anki = await learnPacks(local.media);
  const server = await serverSections(binary);
  const syncCode = currentSyncCode();
  const name = currentPassInfo().name || passBook.list().find((e) => e.id === passBook.activeId())?.name || '';
  // Erst jetzt lesen: Die Abfragen oben haben Namen und Merklisten womöglich nachgeführt.
  const text = buildExport({ now: Date.now(), name, entries: passEntries(), extraSecrets: syncCode ? [syncCode, formatCode(syncCode)] : [], anki, files: local, server });
  const { strToU8, zipSync } = await import('fflate');
  const zip = zipSync({ ...Object.fromEntries(Object.entries(text).map(([path, content]) => [path, strToU8(content)])), ...binary });
  downloadFile(`meine-daten-${safeFileName(name || 'pass')}-${new Date().toISOString().slice(0, 10)}.zip`, zip as BlobPart, 'application/zip');
}
