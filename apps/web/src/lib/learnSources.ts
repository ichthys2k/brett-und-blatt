import { contentPackCollection, readContentPack } from '@brett-und-blatt/engine';
import { setLearnCatalog, setLearnSources, type CatalogTopic, type LearnSource } from '@brett-und-blatt/ui';
import { bundleOf, isForLearning } from './notForLearning';

/*
 * Quellen für eigenen Lernstoff (#793): neben der eigenen Sammlung die importierten Anki-Pakete (IndexedDB) und die offiziellen Pakete,
 * die der Build unter `inhalte/` neben die App legt (#792).
 *
 * GitHub Pages bremst bei vielen Anfragen aus einem Netz (eine Schule teilt sich eine IP). Darum nie alle Pakete einzeln: Die
 * Stoffauswahl im Spiel und der Lernen-Hub lesen nur das Themenverzeichnis (`inhalte/themen.json`) und dann die Pakete des gewählten
 * Themas; wer ein ganzes Fach braucht (Suche in den Inhalten, offline speichern), lädt ein Bündel je Fach (`inhalte/buendel/<fach>.json`).
 */

export interface OfficialPackEntry {
  pfad: string;
  stapel: string;
  notiztyp: string;
  notizen: number;
}

const BASE = `${import.meta.env.BASE_URL}inhalte/`;

/** Zeitgrenze je Datei; sie läuft erst, wenn die Datei wirklich angefragt wird. Bündel sind größer. */
const FETCH_TIMEOUT_MS = 20000;
/** So viele Dateien gleichzeitig. */
const PARALLEL_LOADS = 4;
/** Pausen vor dem zweiten und dritten Versuch (Bremse, kurzer Netzausfall). */
const RETRY_MS = [1500, 4000];

async function fetchText(url: string): Promise<string | null> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (response.ok) return await response.text();
      if (response.status !== 429 && response.status < 500) return null;
    } catch {
      // Netzfehler oder Zeitgrenze: noch einmal
    } finally {
      clearTimeout(timer);
    }
    // Ohne Netz bringt Warten nichts: gleich zum Ausweg (gespeichertes Bündel) oder zur Meldung.
    if (attempt >= RETRY_MS.length || navigator.onLine === false) return null;
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS[attempt]));
  }
}

/** Gelungene Antworten merken, Fehlschläge nicht (der nächste Versuch lädt neu). */
function cached<T>(load: (key: string) => Promise<T | null>): (key: string) => Promise<T | null> {
  const known = new Map<string, Promise<T | null>>();
  return (key) => {
    let promise = known.get(key);
    if (!promise) {
      known.set(key, (promise = load(key)));
      void promise.then((value) => value === null && known.delete(key));
    }
    return promise;
  };
}

async function pooled<I, O>(items: readonly I[], run: (item: I) => Promise<O>): Promise<O[]> {
  const out = new Array<O>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL_LOADS, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await run(items[i]!);
      }
    }),
  );
  return out;
}

function parseJson<T>(text: string | null, valid: (value: unknown) => boolean): T | null {
  if (!text) return null;
  try {
    const value: unknown = JSON.parse(text);
    return valid(value) ? (value as T) : null;
  } catch {
    return null;
  }
}

/** Verzeichnis der offiziellen Pakete (`inhalte/index.json`); leer, wenn es fehlt. */
export async function officialPackIndex(): Promise<OfficialPackEntry[]> {
  const list = parseJson<OfficialPackEntry[]>(await fetchText(`${BASE}index.json`), Array.isArray);
  return (list ?? []).filter((e) => typeof e?.pfad === 'string');
}

function sourceOf(pfad: string, text: string): LearnSource | null {
  try {
    return { key: `bub:${pfad}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(text, pfad)) };
  } catch {
    return null;
  }
}

const bundle = cached(async (name: string) =>
  parseJson<Record<string, string>>(await fetchText(`${BASE}buendel/${name}.json`), (v) => !!v && typeof v === 'object'),
);

/** Ein einzelnes Paket; klappt das nicht (ohne Netz), aus dem vielleicht gespeicherten Bündel des Fachs. */
const packText = cached(async (pfad: string) => (await fetchText(`${BASE}${pfad}.txt`)) ?? (await bundle(bundleOf(pfad)))?.[pfad] ?? null);

/** Ein offizielles Paket als Anki-Text (zum Herunterladen oder Übernehmen) und als Sammlung. */
export async function loadOfficialPack(pfad: string): Promise<{ text: string; source: LearnSource } | null> {
  const text = await packText(pfad);
  const source = text ? sourceOf(pfad, text) : null;
  return text && source ? { text, source } : null;
}

/** Bis zu so vielen Paketen einzeln, darüber die Bündel der Fächer: weniger Anfragen aus einem Netz. */
const SINGLE_MAX = 12;

/** Diese offiziellen Pakete; wirft, wenn eines fehlt. */
export async function loadOfficialPacks(pfade: readonly string[]): Promise<LearnSource[]> {
  let texts: (string | null | undefined)[];
  if (pfade.length <= SINGLE_MAX) texts = await pooled(pfade, packText);
  else {
    const names = [...new Set(pfade.map(bundleOf))];
    const bundles = new Map(await pooled(names, async (name) => [name, await bundle(name)] as const));
    texts = pfade.map((pfad) => bundles.get(bundleOf(pfad))?.[pfad]);
  }
  return pfade.map((pfad, i) => {
    const text = texts[i];
    const source = text ? sourceOf(pfad, text) : null;
    if (!source) throw new Error('Paket fehlt');
    return source;
  });
}

/** Die Bündel dieser Pakete holen; der Service Worker hebt sie auf. `false`, wenn eines fehlt. */
export async function saveForOffline(pfade: readonly string[]): Promise<boolean> {
  const loaded = await pooled([...new Set(pfade.map(bundleOf))], bundle);
  return (await officialCatalog()) !== null && loaded.every(Boolean);
}

const catalog = cached(async (file: string) => parseJson<CatalogTopic[]>(await fetchText(`${BASE}${file}`), Array.isArray));
/** Das Themenverzeichnis; `null`, wenn es nicht zu laden ist. */
export const officialCatalog = (): Promise<CatalogTopic[] | null> => catalog('themen.json');

/** Die importierten Anki-Pakete auf diesem Gerät. */
export async function loadLocalSources(): Promise<LearnSource[]> {
  try {
    const { listPacksLight } = await import('./ankiStore');
    return (await listPacksLight()).map((pack) => ({ key: `apkg:${pack.id}`, group: `Anki-Paket: ${pack.name}`, col: pack.collection }));
  } catch {
    // ohne IndexedDB keine importierten Pakete
    return [];
  }
}

setLearnSources(loadLocalSources);
setLearnCatalog({
  async topics() {
    const list = await officialCatalog();
    if (!list) throw new Error('Themenverzeichnis fehlt');
    return list;
  },
  packs: loadOfficialPacks,
});
