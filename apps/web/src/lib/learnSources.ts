import { contentPackCollection, readContentPack } from '@brett-und-blatt/engine';
import { setLearnSources, type LearnSource } from '@brett-und-blatt/ui';

/*
 * Quellen für eigenen Lernstoff in den Quiz-Spielen (#793, `LearnPicker`): neben der eigenen Sammlung die importierten Anki-Pakete
 * (IndexedDB) und die offiziellen Pakete, die der Build unter `inhalte/` neben die App legt (#792). Beides wird erst geladen, wenn eine
 * Auswahl erscheint; die offiziellen Pakete höchstens je 10 s und höchstens 16 gleichzeitig.
 */

export interface OfficialPackEntry {
  pfad: string;
  stapel: string;
  notiztyp: string;
  notizen: number;
}

const BASE = `${import.meta.env.BASE_URL}inhalte/`;

/** Zeitgrenze je Datei; bei über tausend Paketen darf sie nicht ab Start laufen, sondern erst, wenn die Datei wirklich angefragt wird. */
const FETCH_TIMEOUT_MS = 10000;
/** So viele Pakete gleichzeitig laden (sonst laufen die hinteren Pakete in die Zeitgrenze und fehlen still: Physik, hohe Mathe-Klassen). */
const PARALLEL_LOADS = 16;

async function fetchText(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Verzeichnis der offiziellen Pakete (`inhalte/index.json`); leer, wenn es fehlt. */
export async function officialPackIndex(): Promise<OfficialPackEntry[]> {
  const text = await fetchText(`${BASE}index.json`);
  if (!text) return [];
  try {
    const list = JSON.parse(text) as OfficialPackEntry[];
    return Array.isArray(list) ? list.filter((e) => typeof e?.pfad === 'string') : [];
  } catch {
    return [];
  }
}

/** Ein offizielles Paket als Anki-Text (zum Herunterladen oder Übernehmen) und als Sammlung. */
export async function loadOfficialPack(pfad: string): Promise<{ text: string; source: LearnSource } | null> {
  const text = await fetchText(`${BASE}${pfad}.txt`);
  if (!text) return null;
  try {
    const pack = readContentPack(text, pfad);
    return { text, source: { key: `bub:${pfad}`, group: 'Offizielle Pakete', col: contentPackCollection(pack) } };
  } catch {
    return null;
  }
}

/**
 * Nicht als Lernstoff angeboten: Quartett (Steckbriefe brauchen die Quiz-Spiele noch nicht), Kategorien-Sprint und Wer bin ich? (Wortlisten
 * und Ja-Fragen, keine Fragen mit Antwort) und die Mehrheitsfrage (Umfragen ohne richtige Antwort).
 */
const NOT_FOR_LEARNING = ['quartett/', 'wortspiele/kategorien', 'wortspiele/wer-bin-ich', 'klassenspiele/mehrheit'];
const OFFICIAL_FOR_LEARNING = (entry: OfficialPackEntry) => !NOT_FOR_LEARNING.some((prefix) => entry.pfad.startsWith(prefix));

/** Importierte Anki-Pakete und offizielle Pakete (ohne die eigene Sammlung, die liest `LearnPicker` selbst). */
export async function loadSources(): Promise<LearnSource[]> {
  const out: LearnSource[] = [];
  try {
    const { listPacksLight } = await import('./ankiStore');
    for (const pack of await listPacksLight()) out.push({ key: `apkg:${pack.id}`, group: `Anki-Paket: ${pack.name}`, col: pack.collection });
  } catch {
    // ohne IndexedDB keine importierten Pakete
  }
  const index = (await officialPackIndex()).filter(OFFICIAL_FOR_LEARNING);
  const official: Array<Awaited<ReturnType<typeof loadOfficialPack>>> = new Array(index.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < index.length) {
      const i = next++;
      official[i] = await loadOfficialPack(index[i]!.pfad);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL_LOADS, index.length) }, worker));
  for (const pack of official) if (pack) out.push(pack.source);
  return out;
}

setLearnSources(loadSources);
