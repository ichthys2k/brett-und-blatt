/*
 * Baut aus geprüften Karten ein Anki-Paket (#1145). Wird von `lernpaket.mjs` über Vite geladen, damit die Regeln der Web-App gelten:
 * dieselbe Prüfung wie bei KI-Antworten, dieselben Notiztypen, dasselbe Paketformat.
 */
import { zipSync } from 'fflate';
import { decompress } from 'fzstd';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { addAiCards, ALL_BUB_NOTETYPES, arithmeticWarning, buildApkg, cardSummary, emptyCollection, parseLearnAnswer } from '../../../packages/engine/src';
import { sqlDeps } from '../../web/src/lib/ankiSql';

export interface BuiltPack {
  bytes: Uint8Array;
  cards: { title: string; detail: string; warning: string | null }[];
  skipped: number;
}

/** `json`: `{ "choice": [...], "cloze": [...], "pair": [...], … }` mit den Schlüsseln der KI-Lernarten. */
export async function buildPack(json: string, name: string): Promise<BuiltPack> {
  const parsed = parseLearnAnswer('mix', json);
  if (parsed.cards.length === 0) throw new Error('Keine brauchbare Karte in der Datei.');
  const empty = emptyCollection();
  const added = addAiCards({ ...empty, notetypes: [...empty.notetypes, ...ALL_BUB_NOTETYPES] }, name, parsed.cards);
  if (!added) throw new Error('Ein Notiztyp fehlt.');
  const require = createRequire(import.meta.url);
  const SQL = await initSqlJs({ locateFile: (file: string) => require.resolve(`sql.js/dist/${file}`) });
  const deps = sqlDeps(SQL, decompress, () => {
    throw new Error('zstd wird nicht gebraucht');
  });
  const files = buildApkg({ collection: added.col }, { scheduling: false, media: false }, deps);
  return {
    bytes: zipSync(files),
    cards: parsed.cards.map((card) => ({ ...cardSummary(card.kind, card.fields), warning: arithmeticWarning(card) })),
    skipped: parsed.skipped,
  };
}
