/*
 * Ablage des Werkorts in der offenen Welt (Gruben, Fabrik, Beutel): IndexedDB, nur auf diesem Gerät, nichts geht an den Server.
 * Jeder Pass hat seinen eigenen Werkort (zufällige Kennung unter `WORKSITE_KEY`); beim Entfernen eines Passes wird er vorgemerkt
 * und beim nächsten Start gelöscht, wie die Geländekarten. Das Format steht in `@brett-und-blatt/werkort`.
 *
 * Eine Sicherung schreibt nur geänderte Einträge, alle in einem Vorgang, und nur, wenn der gespeicherte Kopf noch der ist, den
 * dieses Fenster zuletzt gelesen oder geschrieben hat. So überschreibt nie ein zweites Fenster das erste, und ein Stand, der sich
 * nicht lesen ließ, bleibt immer liegen. Läuft auch im Arbeitsfaden; dort gibt die Seite die Kennung hinein.
 */
import { BUILT_RESET, type SavedWorksite, type Worksite, type WorksiteResult } from '@brett-und-blatt/werkort';

/** Steht in `SCOPED_KEYS` und `DEVICE_ONLY_KEYS` (`passes.ts`): je Pass, verlässt das Gerät nie. */
export const WORKSITE_KEY = 'brett-und-blatt:werkort';
export const WORKSITE_PURGE_KEY = 'brett-und-blatt:werkort-loeschen';
/** Kennungen an den gemeinsamen Bergen, deren Konten noch beim Server zu löschen sind (`minePurge.ts`). */
export const MINE_OWNER_PURGE_KEY = 'brett-und-blatt:berg-kennungen-loeschen';
/** Konten beim Spieleserver, die noch zu löschen sind, als `<Berg oder „stadt“>:<Schlüssel>` (`minePurge.ts`). */
export const MINE_PURGE_KEY = 'brett-und-blatt:berg-loeschen';
/** Mit jedem Neuanfang (`BUILT_RESET`) eine neue Datenbank: Alte Stände liest so niemand mehr, auch wenn sie noch nicht gelöscht sind. */
export const WORKSITE_DB = `brett-und-blatt-werkort-${BUILT_RESET}`;
/** Die Datenbanken früherer Anfänge; sie werden beim Start gelöscht. */
export const OLD_WORKSITE_DBS = ['brett-und-blatt-werkort', ...Array.from({ length: BUILT_RESET - 1 }, (_, i) => `brett-und-blatt-werkort-${i + 1}`)];
/** Schlüssel `[Kennung, Eintrag]`, Wert der JSON-Text. */
export const WORKSITE_STORE = 'eintraege';

export interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

type Field = 'id' | 'berg' | 'stadt';
export function idAt(raw: string | null, field: Field = 'id'): string | null {
  try {
    const id = (JSON.parse(raw ?? 'null') as Partial<Record<Field, unknown>> | null)?.[field];
    return typeof id === 'string' && id !== '' ? id : null;
  } catch {
    return null;
  }
}

/** Kennung des Werkorts des aktiven Passes, beim ersten Mal neu. `null`: Dieser Browser speichert nichts. */
export function worksiteId(): string | null {
  try {
    const found = idAt(window.localStorage.getItem(WORKSITE_KEY));
    if (found) return found;
    const id = crypto.randomUUID();
    window.localStorage.setItem(WORKSITE_KEY, JSON.stringify({ id }));
    return id;
  } catch {
    return null;
  }
}

/** Ergänzt die Kennungen dieses Passes; die übrigen bleiben. */
const put = (change: Partial<Record<'berg' | 'stadt', string | undefined>>): void =>
  window.localStorage.setItem(WORKSITE_KEY, JSON.stringify({ ...(JSON.parse(window.localStorage.getItem(WORKSITE_KEY) ?? '{}') as object), ...change }));

/** Kennung dieses Passes an den gemeinsamen Bergen, falls er dort schon war. */
export function mineOwnerHere(): string | null {
  try {
    return idAt(window.localStorage.getItem(WORKSITE_KEY), 'berg');
  } catch {
    return null;
  }
}

/** Dieselbe, beim ersten Mal neu. `null`: Dieser Browser speichert nichts, dann gibt es kein Konto. */
export function mineOwner(): string | null {
  const found = mineOwnerHere();
  const id = found ?? worksiteId();
  if (found || !id) return found;
  const berg = crypto.randomUUID();
  try {
    put({ berg });
    return berg;
  } catch {
    return null;
  }
}

/** Nach „Neu anfangen“: Der neue Stand bekommt beim nächsten Besuch am Berg ein neues Konto, sonst käme alles Gegrabene noch einmal. */
export function dropMineOwner(): void {
  if (mineOwnerHere()) put({ berg: undefined });
}

/** Schlüssel dieses Passes in der öffentlichen Stadt (Schalter `stadtwelt`), falls er dort schon war. */
export function cityKeyHere(): string | null {
  try {
    return cityKeyAt(window.localStorage.getItem(WORKSITE_KEY));
  } catch {
    return null;
  }
}
const cityKeyAt = (raw: string | null): string | null => {
  const key = idAt(raw, 'stadt');
  return key && /^[0-9a-f]{64}$/.test(key) ? key : null;
};

/** Derselbe, beim ersten Mal neu. `null`: Dieser Browser speichert nichts, dann geht es dort nicht. */
export function cityKey(): string | null {
  const found = cityKeyHere();
  if (found || !worksiteId()) return found;
  const stadt = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  try {
    put({ stadt });
    return stadt;
  } catch {
    return null;
  }
}

/** Der nächste Besuch in der öffentlichen Stadt beginnt als neue Person. */
export function dropCityKey(): void {
  if (cityKeyHere()) put({ stadt: undefined });
}

let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(WORKSITE_DB, 1);
    request.onupgradeneeded = () => void request.result.createObjectStore(WORKSITE_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  }).catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

const whole = (id: string): IDBKeyRange => IDBKeyRange.bound([id], [id, []]);

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB'));
  });
}

/** Liegt unter dieser Kennung etwas? Wirft, wenn der Browser nicht speichert. */
export async function hasWorksite(id: string): Promise<boolean> {
  const transaction = (await database()).transaction(WORKSITE_STORE);
  const count = transaction.objectStore(WORKSITE_STORE).count(whole(id));
  await finished(transaction);
  return count.result > 0;
}

async function read(id: string): Promise<SavedWorksite | null> {
  const transaction = (await database()).transaction(WORKSITE_STORE);
  const store = transaction.objectStore(WORKSITE_STORE);
  const keys = store.getAllKeys(whole(id));
  const texts = store.getAll(whole(id)) as IDBRequest<string[]>;
  await finished(transaction);
  if (keys.result.length === 0) return null;
  return Object.fromEntries(keys.result.map((key, n) => [(key as [string, string])[1], texts.result[n]!]));
}

/** Zettel neben einem Stand unter eigener Kennung (`<Kennung>/…`, wird mit dem Pass gelöscht): womit er abgeglichen ist. */
export async function readNote(id: string): Promise<string | null> {
  const transaction = (await database()).transaction(WORKSITE_STORE);
  const text = transaction.objectStore(WORKSITE_STORE).get([id, 'zettel']) as IDBRequest<string | undefined>;
  await finished(transaction);
  return text.result ?? null;
}

export async function writeNote(id: string, text: string): Promise<void> {
  const transaction = (await database()).transaction(WORKSITE_STORE, 'readwrite');
  transaction.objectStore(WORKSITE_STORE).put(text, [id, 'zettel']);
  await finished(transaction);
}

/** `foreign`: Ein anderes Fenster hat inzwischen gespeichert. `full`: kein Platz. `blocked`: Der Browser speichert nicht. */
export type SaveOutcome = 'saved' | 'foreign' | 'full' | 'blocked';
export type LoadOutcome = WorksiteResult | { ok: true; worksite: null } | { ok: false; reason: 'blocked' };

/** Lesen und Schreiben des Formats; hineingereicht, damit der Start der App weder Fabrik noch Gelände lädt. */
export interface WorksiteCodec {
  save(worksite: Worksite): SavedWorksite;
  load(saved: SavedWorksite): WorksiteResult;
  changes(before: SavedWorksite, after: SavedWorksite): { put: [key: string, text: string][]; remove: string[] };
}

export class WorksiteStore {
  /** Was in der Datenbank steht, soweit dieses Fenster weiß. `null`: nicht gelesen oder unlesbar, dann wird nie geschrieben. */
  private known: SavedWorksite | null = null;
  private revision = 0;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly id: string, private readonly codec: WorksiteCodec) {}

  /** `worksite: null`: Hier gibt es noch keinen Werkort. */
  load(): Promise<LoadOutcome> {
    return this.enqueue(async () => {
      this.known = null;
      let saved: SavedWorksite | null;
      try {
        saved = await read(this.id);
      } catch {
        return { ok: false, reason: 'blocked' };
      }
      if (!saved) {
        this.known = {};
        this.revision = 0;
        return { ok: true, worksite: null };
      }
      const result = this.codec.load(saved);
      if (result.ok) {
        this.known = saved;
        this.revision = result.worksite.revision;
      }
      return result;
    });
  }

  /** Erst `load`, sonst kommt `foreign`. Die `revision` zählt die Ablage selbst, damit kein Kopf zweimal gleich aussieht. */
  save(worksite: Worksite): Promise<SaveOutcome> {
    return this.enqueue(async () => {
      const { known } = this;
      if (!known) return 'foreign';
      const saved = this.codec.save({ ...worksite, revision: this.revision + 1 });
      let foreign = false;
      let thrown: unknown = null;
      try {
        const transaction = (await database()).transaction(WORKSITE_STORE, 'readwrite');
        const done = finished(transaction);
        const store = transaction.objectStore(WORKSITE_STORE);
        const head = store.get([this.id, 'kopf']) as IDBRequest<string | undefined>;
        head.onsuccess = () => {
          if (head.result !== known.kopf) {
            foreign = true;
            return transaction.abort();
          }
          const { put, remove } = this.codec.changes(known, saved);
          try {
            for (const key of remove) store.delete([this.id, key]);
            for (const [key, text] of put) store.put(text, [this.id, key]);
          } catch (error) {
            thrown = error;
            transaction.abort();
          }
        };
        await done;
        this.known = saved;
        this.revision += 1;
        return 'saved';
      } catch (error) {
        if (foreign) {
          this.known = null;
          return 'foreign';
        }
        return ((thrown ?? error) as DOMException | null)?.name === 'QuotaExceededError' ? 'full' : 'blocked';
      }
    });
  }

  private enqueue<T>(step: () => Promise<T>): Promise<T> {
    const result = this.queue.then(step);
    this.queue = result.catch(() => undefined);
    return result;
  }
}

export function pendingIds(storage: Storage, key: string): string[] {
  try {
    const list = JSON.parse(storage.get(key) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x !== '') : [];
  } catch {
    return [];
  }
}

/** Merkt den Werkort und die Konten an den Bergen und in der öffentlichen Stadt vor, deren Kennung unter `key` liegt (gewohnter oder beiseite gelegter Schlüssel eines Passes). */
export function queueWorksitePurge(storage: Storage, key: string = WORKSITE_KEY): void {
  const id = idAt(storage.get(key));
  const berg = idAt(storage.get(key), 'berg');
  if (berg) storage.set(MINE_OWNER_PURGE_KEY, JSON.stringify([...new Set([...pendingIds(storage, MINE_OWNER_PURGE_KEY), berg])]));
  const stadt = cityKeyAt(storage.get(key));
  if (stadt) storage.set(MINE_PURGE_KEY, JSON.stringify([...new Set([...pendingIds(storage, MINE_PURGE_KEY), `stadt:${stadt}`])]));
  if (id) storage.set(WORKSITE_PURGE_KEY, JSON.stringify([...new Set([...pendingIds(storage, WORKSITE_PURGE_KEY), id])]));
}

/** Löscht einen Werkort sofort und ganz oder gar nicht; `false`: nicht gelungen. */
export async function purgeWorksite(id: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return true;
  try {
    const transaction = (await database()).transaction(WORKSITE_STORE, 'readwrite');
    transaction.objectStore(WORKSITE_STORE).delete(whole(id));
    // Kopien von Gruppenständen liegen unter `<Kennung>/…`.
    transaction.objectStore(WORKSITE_STORE).delete(IDBKeyRange.bound([`${id}/`], [`${id}/\uffff`, []]));
    await finished(transaction);
    return true;
  } catch {
    return false;
  }
}

/** Löscht die vorgemerkten Werkorte; was nicht gelingt, bleibt für den nächsten Start stehen. */
export async function runWorksitePurge(storage: Storage, purge: (id: string) => Promise<boolean> = purgeWorksite): Promise<void> {
  for (const id of pendingIds(storage, WORKSITE_PURGE_KEY)) {
    if (await purge(id)) storage.set(WORKSITE_PURGE_KEY, JSON.stringify(pendingIds(storage, WORKSITE_PURGE_KEY).filter((x) => x !== id)));
  }
}
