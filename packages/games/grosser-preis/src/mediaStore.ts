/*
 * Ablage der Dateien zu eigenen Tafeln (nur Browser): IndexedDB, nur auf diesem Gerät. Nichts wird hochgeladen, kein Dateiname
 * gespeichert. Jeder Pass hat sein „Dateibuch“ (zufällige Kennung unter `MEDIA_BOOK_KEY`); beim Entfernen eines Passes wird es
 * vorgemerkt und gelöscht, wie die Geländekarten (`@brett-und-blatt/hud/map-data`).
 */
import { BOARDS_KEY, loadBoards } from './boardStore';
import { classifyMedia, fitSize, mediaIdsOf, newMediaId, type MediaKind, type MediaMark } from './media';

/** Steht in `SCOPED_KEYS` und `DEVICE_ONLY_KEYS` (`apps/web/src/lib/passes.ts`): je Pass, verlässt das Gerät nie. */
export const MEDIA_BOOK_KEY = 'brett-und-blatt:preis-medien';
export const MEDIA_PURGE_KEY = 'brett-und-blatt:preis-medien-loeschen';
const DB = 'brett-und-blatt-preis-medien';
const STORE = 'dateien';

export interface StoredMedia {
  book: string;
  id: string;
  kind: MediaKind;
  blob: Blob;
  /** „Stelle im Bild zeigen“: erscheint erst mit der Lösung. */
  mark?: MediaMark;
  /** Gespeichert um (ms). */
  at: number;
}

export class MediaError extends Error {}
const FULL = 'Der Speicher dieses Geräts ist voll. Lösche Tafeln oder Dateien, die du nicht mehr brauchst, oder nimm eine kleinere Datei.';
const BLOCKED = 'Dateien lassen sich in diesem Browser nicht speichern (z. B. im privaten Fenster).';

interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

function bookAt(raw: string | null): string | null {
  try {
    const id = (JSON.parse(raw ?? 'null') as { id?: unknown } | null)?.id;
    return typeof id === 'string' && id !== '' ? id : null;
  } catch {
    return null;
  }
}

/** Dateibuch des aktiven Passes; `create` legt es beim ersten Speichern an. */
function book(create: boolean): string | null {
  try {
    const found = bookAt(window.localStorage.getItem(MEDIA_BOOK_KEY));
    if (found || !create) return found;
    const id = newMediaId();
    window.localStorage.setItem(MEDIA_BOOK_KEY, JSON.stringify({ id }));
    return id;
  } catch {
    return null;
  }
}

let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: ['book', 'id'] });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new MediaError(BLOCKED));
  }).catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

/** Ein Schritt in einer Transaktion; das Ergebnis kommt erst, wenn sie abgeschlossen ist. */
async function run<T>(mode: IDBTransactionMode, step: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    let request: IDBRequest<T>;
    const failed = () => reject(new MediaError((transaction.error ?? request?.error)?.name === 'QuotaExceededError' ? FULL : BLOCKED));
    const transaction = db.transaction(STORE, mode);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = failed;
    try {
      request = step(transaction.objectStore(STORE));
    } catch (error) {
      reject(new MediaError((error as DOMException)?.name === 'QuotaExceededError' ? FULL : BLOCKED));
    }
  });
}

const whole = (id: string): IDBKeyRange => IDBKeyRange.bound([id], [id, []]);

export async function loadMedia(id: string): Promise<StoredMedia | null> {
  const owner = book(false);
  if (!owner || typeof indexedDB === 'undefined') return null;
  try {
    return ((await run('readonly', (store) => store.get([owner, id]))) as StoredMedia | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Kann dieser Browser die Datei abspielen? */
function playable(blob: Blob, kind: 'audio' | 'video'): Promise<boolean> {
  return new Promise((resolve) => {
    const element = document.createElement(kind);
    const url = URL.createObjectURL(blob);
    const done = (ok: boolean) => {
      window.clearTimeout(timer);
      element.removeAttribute('src');
      element.load();
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    const timer = window.setTimeout(() => done(false), 15_000);
    element.preload = 'metadata';
    element.onloadedmetadata = () => done(true);
    element.onerror = () => done(false);
    element.src = url;
  });
}

/** Bild verkleinern und neu kodieren; dabei fallen alle Zusatzangaben (Ort, Kamera, Name) weg. */
async function shrink(file: Blob): Promise<Blob> {
  const broken = new MediaError('Das Bild lässt sich nicht lesen.');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bitmap) throw broken;
  const size = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw broken;
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  let out = await encode('image/webp');
  // Ohne WebP-Ausgabe (manche Safari): JPEG auf weißem Grund, damit Durchsichtiges nicht schwarz wird.
  if (out?.type !== 'image/webp') {
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size.width, size.height);
    out = await encode('image/jpeg');
  }
  bitmap.close();
  if (!out) throw broken;
  return out;
}

/** Prüft und speichert eine gewählte Datei unter einer neuen zufälligen Kennung. Wirft `MediaError` mit verständlicher Meldung. */
export async function addMedia(file: File): Promise<StoredMedia> {
  const found = classifyMedia(file.name, file.size);
  if ('error' in found) throw new MediaError(found.error);
  if (typeof indexedDB === 'undefined') throw new MediaError(BLOCKED);
  // `slice` lässt den Dateinamen zurück.
  const plain = file.slice(0, file.size, found.type);
  let blob: Blob = plain;
  if (found.kind === 'image') blob = await shrink(plain);
  else if (!(await playable(plain, found.kind))) throw new MediaError('Dieser Browser kann die Datei nicht abspielen. Speichere sie als mp3 bzw. mp4 und versuche es noch einmal.');
  const owner = book(true);
  if (!owner) throw new MediaError(FULL);
  const record: StoredMedia = { book: owner, id: newMediaId(), kind: found.kind, blob, at: Date.now() };
  await run('readwrite', (store) => store.put(record));
  return record;
}

export async function setMediaMark(id: string, mark: MediaMark | null): Promise<void> {
  const record = await loadMedia(id);
  if (!record || record.kind !== 'image') return;
  const { mark: _old, ...rest } = record;
  await run('readwrite', (store) => store.put(mark ? { ...rest, mark } : rest));
}

/** Kennungen, auf die eine gespeicherte Tafel zeigt; null, wenn die Ablage der Tafeln nicht lesbar ist (dann wird nichts gelöscht). */
function referenced(): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(BOARDS_KEY);
    const boards = loadBoards();
    if (raw !== null && (JSON.parse(raw) as unknown[]).length !== boards.length) return null;
    return new Set(mediaIdsOf(boards));
  } catch {
    return null;
  }
}

/** Löscht von diesen Dateien die, auf die keine Tafel mehr zeigt. */
export async function forgetMedia(ids: readonly string[]): Promise<void> {
  const owner = book(false);
  const used = referenced();
  if (!owner || !used || typeof indexedDB === 'undefined') return;
  try {
    for (const id of ids) if (!used.has(id)) await run('readwrite', (store) => store.delete([owner, id]));
  } catch {
    // bleibt liegen; `pruneMedia` holt es nach
  }
}

/** Räumt verwaiste Dateien auf. Frisch Gespeichertes bleibt (vielleicht ist in einem anderen Tab das Feld noch offen). */
export async function pruneMedia(minAgeMs = 24 * 60 * 60 * 1000): Promise<void> {
  const owner = book(false);
  if (!owner || typeof indexedDB === 'undefined') return;
  try {
    const records = (await run('readonly', (store) => store.getAll(whole(owner)))) as StoredMedia[];
    await forgetMedia(records.filter((r) => Date.now() - r.at >= minAgeMs).map((r) => r.id));
  } catch {
    // ohne IndexedDB gibt es nichts aufzuräumen
  }
}

function pending(storage: Storage): string[] {
  try {
    const list = JSON.parse(storage.get(MEDIA_PURGE_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x !== '') : [];
  } catch {
    return [];
  }
}

/** Merkt das Dateibuch vor, dessen Kennung unter `key` liegt (gewohnter oder beiseite gelegter Schlüssel eines Passes). */
export function queueMediaPurge(storage: Storage, key: string = MEDIA_BOOK_KEY): void {
  const id = bookAt(storage.get(key));
  if (id) storage.set(MEDIA_PURGE_KEY, JSON.stringify([...new Set([...pending(storage), id])]));
}

async function purgeBook(id: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return true;
  try {
    await run('readwrite', (store) => store.delete(whole(id)));
    return true;
  } catch {
    return false;
  }
}

/** Löscht die vorgemerkten Dateibücher; was nicht gelingt, bleibt für den nächsten Start stehen. */
export async function runMediaPurge(storage: Storage, purge: (id: string) => Promise<boolean> = purgeBook): Promise<void> {
  for (const id of pending(storage)) {
    if (await purge(id)) storage.set(MEDIA_PURGE_KEY, JSON.stringify(pending(storage).filter((x) => x !== id)));
  }
}
