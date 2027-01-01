/*
 * Welche Fabrik der aktive Pass öffnet (#2577). Regel:
 * - Jeder Pass hat seine eigene. Ohne Pass gilt die alte des Geräts; wird daraus ein Pass, nimmt er sie mit.
 * - Liegt noch die alte Fabrik aus der Zeit vor den Pässen da und gehört niemandem, bekommt sie der einzige Pass ohne Frage.
 *   Bei mehreren wird gefragt; ein Nein lässt sie liegen, und solange der Pass nichts Eigenes gesichert hat, wird wieder gefragt.
 * - Ein Gast bekommt nie die alte, denn seine Fabrik verschwindet mit ihm.
 * Der Stand selbst wird dabei nie angefasst, nur der Verweis des Passes darauf geschrieben.
 */
import { askConfirm } from '@brett-und-blatt/ui';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { FACTORY_KEY, OLD_FACTORY, factoryIdAt, removeBeside } from '../../lib/factoryStore';
import { passBook, type createPassBook } from '../../lib/passes';
import { openOwn, type WorksitePort } from '../../lib/worksiteHub';
import { WORKSITE_PURGE_KEY, hasWorksite, pendingIds } from '../../lib/worksiteStore';

type Book = Pick<ReturnType<typeof createPassBook>, 'list' | 'activeId' | 'activeIsGuest' | 'readStored'>;

/** Zugang zur eigenen Fabrik; `id` fehlt, wenn dieser Browser nichts speichert. */
export interface SoloPort extends WorksitePort {
  id?: string;
}

/** Darf dieser Pass die Fabrik aus der Zeit vor den Pässen noch bekommen? */
function oldFree(book: Book, storage: Pick<globalThis.Storage, 'getItem'>): boolean {
  const active = book.activeId();
  return !book.activeIsGuest()
    && !book.list().some((entry) => !entry.guest && entry.id !== active && factoryIdAt(book.readStored(entry.id, FACTORY_KEY)) === OLD_FACTORY)
    && !pendingIds({ get: (key) => storage.getItem(key), set: () => undefined }, WORKSITE_PURGE_KEY).includes(OLD_FACTORY);
}

/** Liegt eine bisherige Fabrik da, die dieser Pass öffnen kann? Nur gelesen, nichts wird vergeben. */
export async function hasOldFactory(
  book: Book = passBook, storage: Pick<globalThis.Storage, 'getItem'> = window.localStorage, exists: (id: string) => Promise<boolean> = hasWorksite,
): Promise<boolean> {
  const known = factoryIdAt(storage.getItem(FACTORY_KEY));
  if (known && (await exists(known))) return true;
  return oldFree(book, storage) && (await exists(OLD_FACTORY));
}

/** Sucht oder vergibt die Kennung. Wirft, wenn sich nichts lesen oder merken lässt; dann ist nichts vergeben. */
export async function findFactory(
  book: Book, storage: Pick<globalThis.Storage, 'getItem' | 'setItem'>, exists: (id: string) => Promise<boolean>, ask: (name: string) => Promise<boolean>,
): Promise<string> {
  const mine = (): string | null => factoryIdAt(storage.getItem(FACTORY_KEY));
  const take = (id: string): string => {
    const text = JSON.stringify({ id });
    storage.setItem(FACTORY_KEY, text);
    if (storage.getItem(FACTORY_KEY) !== text) throw new Error('Kennung der Fabrik nicht gemerkt');
    return id;
  };
  const known = mine();
  if (known && (known === OLD_FACTORY || (await exists(known)))) return known;

  const active = book.activeId();
  const others = book.list().filter((entry) => !entry.guest && entry.id !== active);
  if (oldFree(book, storage)) {
    const old = await exists(OLD_FACTORY);
    const alone = others.length === 0 && !known;
    if (old ? alone || (await ask(book.list().find((entry) => entry.id === active)?.name ?? '')) : active === null && alone) return take(OLD_FACTORY);
  }
  // Während der Frage kann ein zweiter Aufruf schon vergeben haben.
  return mine() ?? take(crypto.randomUUID());
}

/** `?anlieferung=1`: Eine Fabrik, die jetzt neu beginnt, bekommt Baustellen und Träger. Eine vorhandene bleibt, wie sie ist. */
export const deliveryAsked = (): boolean => /[?&]anlieferung=1\b/.test(globalThis.location?.hash ?? '');

let asking: Promise<boolean> | null = null;
/** Wer die Seite während der Frage verlässt und wiederkommt, bekommt dieselbe Frage, nicht eine zweite. */
const askOld = (name: string): Promise<boolean> => (asking ??= askConfirm({
  title: 'Ist das deine Fabrik?',
  text: `Hier liegt eine Fabrik aus der Zeit, als sich alle an diesem Gerät eine geteilt haben. Jetzt hat jeder Pass seine eigene.${name ? ` Du spielst gerade als ${name}.` : ''} Hast du sie gebaut? Dann gehört sie ab jetzt zu deinem Pass. Wenn nicht, beginnst du eine neue, und die alte bleibt für die anderen liegen.`,
  action: 'Ja, das ist meine', cancel: 'Nein, neu beginnen',
}).finally(() => {
  asking = null;
}));

const NOT_SAVING: SoloPort = { alone: true, load: async () => ({ ok: false, reason: 'blocked' }), save: async () => 'blocked', release: () => undefined };

export async function openSolo(gone: AbortSignal): Promise<SoloPort> {
  let id: string;
  try {
    const { localStorage } = window;
    const before = factoryIdAt(localStorage.getItem(FACTORY_KEY));
    id = await findFactory(passBook, localStorage, hasWorksite, askOld);
    // Erst nein, dann ja: Unter der ersten Kennung ist nie etwas gesichert worden, nur Merker liegen noch da.
    if (before && before !== id) removeBeside({ remove: (key) => localStorage.removeItem(key), keys: () => Object.keys(localStorage) }, before);
  } catch (error) {
    console.warn('Fabrik im Gelände: Speichern geht hier nicht', error);
    return NOT_SAVING;
  }
  return { ...(await openOwn(`brett-und-blatt:fabrik-gelaende:${id}`, id, DIG_VERSIONS, gone)), id };
}

/** Was „Neu anfangen“ löscht, für die Rückfrage. */
export function restartWarning(buildings: number, lines: number, plots: number): string {
  const built = [
    buildings === 0 ? '' : `${buildings === 1 ? '1 Bauteil' : `${buildings.toLocaleString('de-DE')} Bauteile`}`,
    lines === 0 ? '' : `${lines === 1 ? '1 Linie' : `${lines} Linien`}`,
    plots === 0 ? '' : `${plots === 1 ? '1 eigener Bauplatz' : `${plots} eigene Bauplätze`}`,
  ].filter(Boolean);
  return `Alles, was du an dieser Fabrik gebaut hast, ist dann weg${built.length > 0 ? ` (${built.join(', ')})` : ''}: Häuser, Bänder, Linien, Gleise, das Material in den Lagern und die Siedlungen mit allem, was geliefert wurde. Das lässt sich nicht zurücknehmen. Danach steht wieder die kleine Fabrik vom Anfang da. Gegrabene Gruben und die Fabriken anderer Pässe bleiben.`;
}
